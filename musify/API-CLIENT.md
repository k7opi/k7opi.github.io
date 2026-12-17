# 客户端对接文档（外部应用 / 安卓 APP）

本文档面向**第三方客户端**（安卓 / iOS / 桌面 / 小程序 / 脚本），只描述如何调用本服务后端。
不含本项目网页端的任何实现细节，只列后端契约与对接时必须注意的事项。

- 文档基准：代码 `routes/api.js`、`routes/users.js`、`utils/response.js`、`utils/validate.js`

---

## 目录

1. [基础信息](#1-基础信息)
2. [响应信封与错误码](#2-响应信封与错误码)
3. [鉴权与会话](#3-鉴权与会话)
4. [数据模型](#4-数据模型)
5. [音乐接口](#5-音乐接口)
6. [账号接口](#6-账号接口)
7. [歌单接口](#7-歌单接口)
8. [限流与频控](#8-限流与频控)
9. [对接注意事项（必读）](#9-对接注意事项必读)

---

## 1. 基础信息

| 项 | 值 |
| --- | --- |
| 传输协议 | HTTP/1.1；线上为 **HTTPS** |
| 线上基础地址 | `https://musicplayer-261259-9-1300751866.sh.run.tcloudbase.com` |
| 音乐数据分区 | `/api/music/*`（GET） |
| 账号与歌单分区 | `/users/*`（POST） |
| 请求编码 | `GET` 用 URL query；`POST` 用 `application/x-www-form-urlencoded` 或 `application/json` 均可 |
| 响应编码 | `application/json; charset=utf-8`，唯一例外是验证码图片（SVG） |
| 时间字段 | 均为**毫秒**时间戳（`expireAt`） |
| ID 字段 | 一律按**字符串**处理（网易云的 `musicrid` 原始类型是数字，服务端会统一成字符串返回） |
| 分页页码 | 一律**从 1 开始** |
| 接口鉴权 | 请求体里的 `token` 字段（**不是** `Authorization` 头，见 N-3） |

**判定请求成功只能看响应体 `code`，不能只看 HTTP 状态码。**

---

## 2. 响应信封与错误码

两个分区共用同一信封，没有例外：

```json
// 成功
{ "code": 0, "message": "ok", "data": { } }

// 失败（HTTP 状态码仍是 200）
{ "code": 4004, "message": "MV 暂不可用", "data": null }

// 字段级校验失败（仅 4001，data 带出错字段）
{ "code": 4001, "message": "用户名长度应为 5-18 个字符", "data": { "field": "username", "reason": "用户名长度应为 5-18 个字符" } }
```

`message` 是**可直接展示给用户**的中文文案，客户端不必再自建提示映射（也可按业务需要自定义文案）。

### 错误码总表

| code | 含义 | 客户端建议处理 |
| --- | --- | --- |
| `0` | 成功 | 读取 `data` |
| `4000` | 参数非法（缺必填 / 整体格式错） | 提示 `message`，检查调用参数 |
| `4001` | 字段级校验失败 | 按 `data.field` 定位到具体输入框，提示 `data.reason` 或 `message` |
| `4004` | 无数据 / 不存在 | 展示空态，不要当错误弹窗 |
| `4010` | 未登录（未携带凭证） | 提示并跳登录；**不要**清除本地凭证 |
| `4011` | 凭证已过期 | 清除本地凭证 → 重新登录 |
| `4012` | 凭证无效（被篡改 / 已被吊销 / 账号已注销） | 清除本地凭证 → 重新登录 |
| `4029` | 频控 / 操作过于频繁 | 按 `message` 提示，冷却后再重试（不要立即重试） |
| `4030` | 版权或登录态受限 | 提示「需要会员/版权受限」，禁用播放按钮 |
| `4090` | 资源已存在（冲突） | 友好提示，不计为失败（如「已在歌单中」） |
| `5000` | 上游异常或超时 | 提示稍后重试，可退避重试 1~2 次 |
| `5020` | 上游响应不可解析 | 同 `5000` |

### HTTP 层面的例外

业务失败都返回 HTTP 200，但**下面几种情况 HTTP 状态码不是 200**，客户端必须同时容错：

| 情况 | HTTP | 响应体 |
| --- | --- | --- |
| 路径不存在 | `404` | `{"code":4004,"message":"Not Found","data":null}` |
| 未捕获异常 | `5xx` | `{"code":500,"message":"服务器错误！","data":null}` |

因此建议的解析顺序是：**先按 `code` 判断**；若响应体不是 JSON（例如网关层错误页），再按 HTTP 状态码兜底。

---

## 3. 鉴权与会话

### 3.1 凭证形态

- 登录成功后由 `POST /users/loginpost` 返回 `data.token`，是一个**Base64 字符串**（AES 加密的 JWT）。
- 该凭证**不透明**：客户端不要尝试解析、解码或自行拼接，只能原样保存与回传。
- 服务端不设置任何 Cookie，会话状态完全由客户端保存的 `token` 承担。

### 3.2 如何携带

**只放在请求体字段 `token` 里**（`POST`，JSON 或表单均可）：

```json
{ "token": "kCvFv782r4Rhm+sb5ah4HfmcBy9xhspG...", "musicrid": "228908", "source": "kuwo" }
```

`POST /users/loginstatus`、`/logout`、`/addlist`、`/delete`、`/mylist` 这五个接口**必须**携带。

> 服务端也接受 `?token=` 查询参数，但**不建议**使用：会出现在日志与代理访问记录里。

### 3.3 有效期与滑动续期

| 项 | 值 |
| --- | --- |
| 有效期 | **72 小时**（自签发或上次续期起） |
| 续期阈值 | 剩余有效期 **不足 36 小时**时自动续期 |
| 续期表现 | 该次成功响应的 `data` 里**额外多一个 `token` 字段** |

客户端规则（务必实现）：

1. 每次调用**需要鉴权的接口**后，检查响应 `data` 里是否出现 `token`；
2. 出现即**覆盖**本地保存的旧值；没出现表示无需更新，**不要**清空本地 token；
3. `data.token` 是老凭证的**替代品**，不是附加凭证——覆盖后旧值立即作废。

> 说明：`data` 为 `null` 或非对象的成功响应（如 `/logout`）不会携带新凭证。

### 3.4 退出登录

`POST /users/logout` 会使 **`tokenVersion` 递增**，从而让**该账号在所有设备上的旧凭证一起失效**（服务端无按设备会话表）。

客户端登出流程建议：先尽力调用 `/logout`（失败也不阻塞），再无条件清除本地凭证。

### 3.5 登录态三态区分

| code | 含义 | 客户端动作 |
| --- | --- | --- |
| `4010` | 从未登录 / 未带 token | 弹登录框，**保留**本地凭证 |
| `4011` | 凭证存在但过期 | 清凭证 → 重新登录（可静默尝试一次） |
| `4012` | 凭证被篡改 / 被吊销 / 账号不存在 | 清凭证 → 重新登录 |

---

## 4. 数据模型

### 4.1 Song（歌曲对象）

搜索、榜单、歌手、歌单返回的列表元素都是该结构：

```json
{
  "musicrid": "228908",
  "name": "晴天",
  "artist": "周杰伦",
  "album": "叶惠美",
  "pic": "https://img1.kuwo.cn/star/albumcover/300/120/s3s94/93/211513640.jpg",
  "source": "kuwo",
  "mvid": "228908"
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `musicrid` | string | 歌曲在该音源内的唯一 ID，取播放地址/歌词时必须回传 |
| `name` | string | 歌名，空值已被兜底为「未知歌曲」 |
| `artist` | string | 歌手，多歌手用 ` / ` 分隔，空值兜底为「未知歌手」 |
| `album` | string | 专辑名，可能为空串 |
| `pic` | string | 封面图 URL，可能为空串 |
| `source` | string | 音源标识：`kuwo` / `netease` / `qq`，**原样回传** |
| `mvid` | string | MV ID；**空串表示无 MV**，非空才能调 MV 接口 |

### 4.2 音源标识

| `source` | 含义 | `musicrid` 形态 | `mvid` 形态 |
| --- | --- | --- | --- |
| `kuwo` | 酷我音乐 | 纯数字串，如 `228908` | 与 `musicrid` 相同 |
| `netease` | 网易云音乐 | 纯数字串，如 `186016` | 纯数字串 |
| `qq` | QQ音乐 | 字母数字串，如 `0039MnYb0qxYhV` | 形如 `p0011tzl846`（**不是数字**） |

`source` 只有这三个取值，其它值一律 `4000`。所有「按歌曲操作」的接口（播放地址、歌词、MV、歌单增删）都必须把 `musicrid`/`mvid` 与其原始 `source` 配对回传，**不能混源**。

---

## 5. 音乐接口

所有接口均为 `GET /api/music/*`，参数走 query，**无需登录**。

### 5.1 GET /api/music/sources

音源元数据，可用于动态渲染音源切换控件。

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| 无 | — | — |

```json
{ "code": 0, "message": "ok", "data": { "list": [
  { "source": "kuwo", "label": "酷我音乐", "supportsMv": true },
  { "source": "netease", "label": "网易云音乐", "supportsMv": true },
  { "source": "qq", "label": "QQ音乐", "supportsMv": true }
] } }
```

### 5.2 GET /api/music/search

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `source` | 是 | `kuwo` / `netease` / `qq` |
| `keyword` | 是 | 关键词，需 URL 编码 |
| `page` | 否 | 页码，从 1 开始，默认 1 |

```json
{ "code": 0, "message": "ok", "data": {
  "source": "kuwo", "keyword": "周杰伦", "page": 1,
  "pageSize": 30, "total": 3600, "hasMore": true,
  "list": [ /* Song[] */ ]
} }
```

| 失败 code | 触发条件 |
| --- | --- |
| `4000` | 缺 `source`/`keyword`，或 `source` 不支持 |
| `4029` | QQ 源触发上游频控（后端已重试 3 次仍为空） |
| `5000` | 上游超时/异常 |

### 5.3 GET /api/music/chart

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `type` | 是 | `1` 热歌 / `2` 飙升 / `3` 新歌 / `4` 抖音热歌 |

```json
{ "code": 0, "message": "ok", "data": { "type": 1, "total": 100, "hasMore": false, "list": [ /* Song[] */ ] } }
```

- 仅 `kuwo` 音源，`source` 恒为 `"kuwo"`；一次最多 100 条，**不分页**。
- 失败：`4000`（缺/非法 `type`）、`4004`（榜单无数据）。

### 5.4 GET /api/music/artist

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 酷我歌手 ID（数字字符串） |

```json
{ "code": 0, "message": "ok", "data": { "artistId": "336", "total": 200, "hasMore": false, "list": [ /* Song[] */ ] } }
```

- 最多 200 条，**不分页**。失败：`4000`（缺 `id`）、`4004`（该歌手无歌曲）。

### 5.5 GET /api/music/url

获取播放直链。

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `source` | 是 | 音源 |
| `id` | 是 | 该音源的 `musicrid` |

```json
{ "code": 0, "message": "ok", "data": {
  "source": "kuwo", "id": "228908",
  "url": "http://kw-er.kuwo.cn/.../M800000bYDlc2XxKLs.mp3?bitrate$320...",
  "bitrate": 320, "format": "mp3",
  "isFragment": false,
  "expireAt": 1794132095038
} }
```

| 字段 | 说明 |
| --- | --- |
| `url` | 可直接交给播放器使用的直链（多为 `http://`，见 N-6） |
| `bitrate` | 码率；`0` 表示上游未返回 |
| `format` | `mp3` / `flac` 等 |
| `isFragment` | `true` 表示只拿到**试听片段**（能播但时长不足），可提示用户但不要阻断播放 |
| `expireAt` | 毫秒时间戳，地址的保守过期时间（与后端 10 分钟缓存对齐） |

| 失败 code | 触发条件 |
| --- | --- |
| `4000` | 缺 `source`/`id` |
| `4030` | 该曲目需要会员或登录态（版权限制，非故障） |
| `4004` | 全链路都拿不到地址 |
| `5000` | 上游超时/异常 |

### 5.6 GET /api/music/lyric

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `source` | 是 | 音源 |
| `id` | 是 | 该音源的 `musicrid` |

```json
{ "code": 0, "message": "ok", "data": {
  "source": "kuwo", "id": "228908",
  "format": "lines", "count": 63,
  "lines": [ { "time": 0, "text": "晴天 - 周杰伦" }, { "time": 2.25, "text": "词：周杰伦" } ]
} }
```

- `lines[].time` 是**数字秒**（带小数），按时间升序；`text` 已去除时间戳与增强标记。
- `format` 仅作信息保留（`lines` / `lrc`），客户端**无需分支**，一律按 `lines` 渲染。
- 失败：`4000`（缺参）、`4004`（暂无歌词）、`5000`（上游超时/异常，整体 12 秒上限）。

### 5.7 GET /api/music/mv

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `source` | 是 | 音源 |
| `id` | 是 | 歌曲的 **`mvid`**（不是 `musicrid`；酷我两者相同，QQ 不同） |
| `name` | 否 | 歌名，仅用于生成 `title` |
| `artist` | 否 | 歌手，仅用于生成 `title` |

```json
{ "code": 0, "message": "ok", "data": {
  "source": "kuwo", "id": "228908", "title": "晴天 - 周杰伦",
  "url": "http://kw-bj.kuwo.cn/.../3517704569.mp4?bitrate$512...",
  "expireAt": 1794132096185
} }
```

- 返回 **mp4 直链**，由客户端自行播放。
- 失败：`4000`（缺参）、`4030`（版权受限/无登录态）、`4004`（无可用直链）。

---

## 6. 账号接口

全部为 `POST /users/*`。

### 6.1 登录流程总览

```
POST /users/captoken      -> data.token（验证码 token，形如 Mxxxxxxxxxxxxxxx）
GET  /users/captcha?token= -> SVG 图片（同时读响应头 X-Captcha-Token）
用户输入图中字符
POST /users/loginpost      { username, password, captcha, token }
                          -> data.token（登录凭证，72 小时）
```

### 6.2 POST /users/captoken

申请验证码 token。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `token` | 否 | 手上已有且仍有效的 token；首次调用可不传或传 16 位占位串 |

```json
{ "code": 0, "message": "获取验证码token成功", "data": { "token": "M3CEXYTOxNoeXzuT", "reused": false } }
{ "code": 0, "message": "有效token",           "data": { "token": "M3CEXYTOxNoeXzuT", "reused": true } }
```

- 两种情况 `code` 都是 `0`，直接取 `data.token` 即可；`reused:true` 表示沿用了传入的 token。
- 失败：`4029`（同 IP 10 分钟超过 20 次）、`5000`。

### 6.3 GET /users/captcha

**这是唯一不返回 JSON 信封的接口**，响应体就是图片。

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `token` | 是 | 上一步拿到的 token |
| `timer` | 否 | 时间戳，用于绕过客户端/中间层缓存，建议每次刷新都带上 |

响应头：

```
Content-Type: image/svg+xml; charset=utf-8
X-Captcha-Token: MEBOq6tVEvWTkbRD
Cache-Control: no-store
```

要点：

- 返回 **SVG**（150×44），可直接用支持 SVG 的图片组件渲染；不支持则需自行栅格化（见 N-10）。
- 响应体是 SVG 矢量路径，**无法从响应文本里读出答案**，也不需要做 OCR。
- 服务端异常时会返回 JSON 信封且 `Content-Type` 不是图片，**必须先判断 `Content-Type`**。

### 6.4 POST /users/loginpost

| 字段 | 必填 | 校验 | 说明 |
| --- | --- | --- | --- |
| `username` | 是 | 非空 | 用户名**或**邮箱，二选一匹配 |
| `password` | 是 | 非空 | 明文密码（登录不校验强度） |
| `captcha` | 是 | 非空 | 图中字符，**不区分大小写** |
| `token` | 是 | 16 位 `[A-Za-z0-9_]` | 验证码 token（来自 `captoken`） |

```json
{ "code": 0, "message": "登录成功", "data": { "token": "kCvFv782r4Rhm+sb5ah4Hfmc...", "username": "admin" } }
```

| 失败 code | message | `data.field` |
| --- | --- | --- |
| `4001` | `请输入用户名或邮箱` | `username` |
| `4001` | `请输入密码` | `password` |
| `4001` | `验证码已失效，请刷新验证码` | `token` |
| `4001` | `验证码错误` | `captcha` |
| `4001` | `用户名或密码错误` | `username` / `password` |
| `4029` | `尝试过于频繁，请 N 秒后再试` | — |
| `4029` | `失败次数过多，请 N 秒后再试` / `账号已临时锁定，请 N 秒后再试` | — |
| `5000` | `服务器繁忙，请稍后重试` | — |

- 「用户不存在」与「密码错误」**共用同一文案**，客户端不要尝试从文案反推账号是否存在。
- 同一验证码 token **一次性使用**：无论成功、验证码错误还是密码错误，它都已被销毁，重试必须重新走 `captoken` + `captcha`。

### 6.5 POST /users/registerpost

需先调 `POST /users/getMailCode` 获取邮箱验证码。

| 字段 | 必填 | 校验 |
| --- | --- | --- |
| `username` | 是 | 5-18 位，仅数字/字母/下划线 |
| `password` | 是 | 8-64 位，且同时包含字母与数字 |
| `mail` | 是 | 邮箱格式，顶级域名 2-63 位 |
| `code` | 是 | 6 位数字邮箱验证码 |

```json
{ "code": 0, "message": "注册成功", "data": { "username": "demo_user" } }
```

| 失败 code | 典型 message | `data.field` |
| --- | --- | --- |
| `4001` | `缺少用户名` / `用户名长度应为 5-18 个字符` / `用户名只能包含数字、英文字母和下划线` | `username` |
| `4001` | `缺少密码` / `密码长度应为 8-64 位` / `密码需同时包含字母和数字` | `password` |
| `4001` | `缺少邮箱` / `邮箱格式错误，请检查后重试` | `mail` |
| `4001` | `缺少邮箱验证码` / `邮箱验证码格式错误` | `code` |
| `4001` | `邮箱验证码不正确` / `邮箱验证码已过期，请重新获取` | `code` |
| `4090` | `用户名或邮箱已被使用` | — |
| `4029` | `操作过于频繁，请 N 秒后再试` | — |
| `5000` | `注册失败，请稍后重试` | — |

> 注意字段名是 **`password`**，不能写成 `password1`，否则会被判定为「缺少密码」。

### 6.6 POST /users/getMailCode

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `mail` | 是 | 邮箱 |

```json
{ "code": 0, "message": "验证码已发送", "data": { "mail": "a@b.com", "expireAt": 1794132095038 } }
```

| 失败 code | 触发条件 |
| --- | --- |
| `4001` | 邮箱缺失或格式错（`data.field: mail`） |
| `4029` | 同一邮箱 60 秒内重复请求 |
| `4090` | 该邮箱已注册 |
| `5000` | SMTP 发送异常 / 数据库异常 |

验证码有效期 10 分钟，一次性使用；同一邮箱只保留最新一条。

### 6.7 POST /users/loginstatus

校验登录态。需鉴权。

```json
// 请求
{ "token": "..." }
// 成功
{ "code": 0, "message": "获取成功", "data": { "username": "admin" } }
```

失败只有 `4010` / `4011` / `4012` 三种（另加 `5000`）。

> 名字叫 loginstatus，但它是 **POST 且需要请求体**，不能当 GET 心跳使用。

### 6.8 POST /users/logout

需鉴权。

```json
{ "code": 0, "message": "退出成功", "data": null }
```

- 成功后该账号**所有设备**的旧凭证立即失效。
- 凭证本就无效时返回 `4012`，客户端仍应清除本地凭证。

---

## 7. 歌单接口

三个接口均需鉴权（请求体带 `token`）。

### 7.1 POST /users/addlist

| 字段 | 必填 | 校验 |
| --- | --- | --- |
| `token` | 是 | 登录凭证 |
| `musicrid` | 是 | 非空，1-64 字符；`0` / `"0"` 视为非法 |
| `name` | 是 | 非空，≤200 字符 |
| `artist` | 是 | 非空，≤200 字符 |
| `source` | 是 | `kuwo` / `netease` / `qq` |
| `album` | 否 | 缺省空串 |
| `pic` | 否 | 缺省空串 |
| `mvid` | 否 | `null` / `0` / `"0"` 一律归一为空串 |

```json
// 成功
{ "code": 0, "message": "已添加到我的歌单", "data": { "musicrid": "228908", "source": "kuwo" } }
// 已存在
{ "code": 4090, "message": "该歌曲已在你的歌单中", "data": null }
```

- 唯一性由 `userid + musicrid + source` 决定，**同一首歌在不同音源下算两首**。
- `source` 必须与歌曲真实来源一致，否则后续播放、歌词、删除都会对不上。
- 单用户上限 **2000 首**，达到上限返回 `4001` 且 `data.field` 为 `"list"`。
- `4090` 建议按「已收藏」友好提示，不要弹错误框。

### 7.2 POST /users/delete

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `token` | 是 | 登录凭证 |
| `musicrid` | 是 | 同上 |
| `source` | 是 | 同上（漏传直接 `4001`，不是静默失败） |

```json
// 成功
{ "code": 0, "message": "已从歌单删除", "data": { "musicrid": "228908" } }
// 本来就不在歌单
{ "code": 4004, "message": "该歌曲不在你的歌单中", "data": null }
```

### 7.3 POST /users/mylist

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `token` | 是 | 登录凭证 |
| `page` | 否 | 页码，从 1 开始，默认 1 |
| `pageSize` | 否 | 每页条数，默认 50，上限 100 |

```json
{ "code": 0, "message": "获取成功", "data": {
  "page": 1, "pageSize": 50, "total": 128, "hasMore": true,
  "list": [ /* Song[] */ ]
} }
```

```json
// 空歌单（注意 code 仍是 0）
{ "code": 0, "message": "您的歌单暂无音乐", "data": { "page": 1, "pageSize": 50, "total": 0, "hasMore": false, "list": [] } }
```

- 排序：`updatedAt` **倒序**（同一毫秒用 `_id` 兜底，翻页稳定）。
- 翻页依据只用 `hasMore`；`pageSize` 超过 100 会被压到 100，客户端应按返回的 `pageSize` 而不是自己传的值计算。
- 歌单为空是**正常状态**，`code` 为 `0`，不要提示为错误。

---

## 8. 限流与频控

| 接口 | 维度 | 规则 | 超限返回 |
| --- | --- | --- | --- |
| `/users/captoken` | IP | 10 分钟 20 次 | `4029` |
| `/users/registerpost` | IP | 10 分钟 20 次 | `4029` |
| `/users/loginpost` | IP | 10 分钟 30 次失败 | `4029` |
| `/users/loginpost` | 账号 | 连续 5 次失败 → 锁定 15 分钟 | `4029` |
| `/users/getMailCode` | 邮箱 | 60 秒 1 次 | `4029` |
| `/api/music/search` | 上游 | QQ 源触发上游频控（后端内部重试 3 次） | `4029` |

收到 `4029` 时**不要立即重试**，应展示 `message` 中的等待秒数并冷却；对搜索类 `4029` 可做 ≤2 次的指数退避。

---

## 9. 对接注意事项（必读）

### 通用

**N-1 只信 `code`，不要信 HTTP 状态码。**
业务失败一律 HTTP 200。判定成功条件固定为 `code == 0`；同时要能容忍 404/5xx 的 JSON 信封与非 JSON 错误页。

**N-2 `message` 直接给用户看。**
文案为中文且面向终端用户；如需多语言，客户端按 `code` + `data.field` 自行映射，不要解析 `message` 文本。

**N-3 鉴权走请求体 `token` 字段，不是 `Authorization` 头。**
服务端 CORS 只允许 `X-Requested-With, Content-Type`，自定义请求头会在浏览器环境被预检拦截。
安卓/iOS 原生 HTTP 客户端虽不受 CORS 约束，但服务端只认请求体里的 `token`，**放到 Header 不会被识别，会直接返回 `4010`**。

**N-4 必须实现滑动续期。**
忘记处理响应里新增的 `data.token`，用户会在登录 72 小时后被迫重新登录。

**N-5 `musicrid` / `mvid` / `source` 三件套成对使用，不要混源。**
同一首歌在不同音源是不同记录；`mvid` 与 `musicrid` 在 QQ 源上完全不同值。

### 媒体与网络安全（安卓重点）

**N-6 播放/MV 直链大多是非 HTTPS 的 `http://` 外链（第三方 CDN），不在本服务域名下。**

- 服务端接口本身是 HTTPS，但 `data.url` 可能返回 `http://`。
- 安卓 9（API 28）起默认禁止明文流量：未开启 `usesCleartextTraffic` 时，播放器会直接失败（ExoPlayer 抛 `CleartextHttpTrafficNotPermittedException`，或表现为 I/O 错误 / 无法准备）。
- 处理方式二选一：
  1. 在 `network_security_config.xml` 中为 **相关 CDN 域名**开启 `cleartextTrafficPermitted="true"`（比全局放开更安全，`android:usesCleartextTraffic="true"` 仅建议用于调试）；
  2. 若在 WebView 内播放，需设置混合内容策略（`MIXED_CONTENT_ALWAYS_ALLOW` 或按域名放行）。
- 若客户端运行在 `http://` 调试环境（如内嵌 WebView），请求本服务的 HTTPS 接口可能受混合内容限制，**建议调试环境同样使用 HTTPS，或使用原生网络栈发起请求**。

**N-7 直链有时效，必须处理过期。**
`url` 带签名参数，`expireAt` 只是**保守估计**。规则：

- 不要写入数据库长期存储，不要跨设备复用；
- 只在内存缓存，过期或播放失败（401/403/连接拒绝）时**重新请求** `/api/music/url`；
- 不要死等 `expireAt`，上游真实有效期可能更短。

**N-8 `isFragment: true` 要提示但不要阻断。**
酷我部分曲目只给约 11 秒试听，接口仍返回 `code:0`。建议提示「仅提供试听片段」并允许播放，同时不要把它当作错误重试。

**N-9 `4030` 是版权限制，不是故障。**
网易云 VIP 曲目、QQ 无版权曲目、部分 MV 在未配置服务端登录态时一律 `4030`。客户端应禁用播放并提示，**不要无限重试**。

**N-10 验证码是 SVG。**
若客户端图片组件不支持 SVG（部分安卓原生 `ImageView` 不支持），需自行栅格化（如 AndroidSVG、Coil 的 SVG 解码器）。不要尝试从 SVG 文本提取答案。

### 数据处理

**N-11 歌词是结构化行，不要再解析 LRC。**
`lines` 已是 `{time: 秒, text}` 升序数组；同一时间点可能有多行（中英双语），需要合并展示时由客户端自行处理。

**N-12 后端有进程内缓存，不等于你的缓存。**
播放地址/歌词/MV 在服务端有 10/30/10 分钟缓存，多实例部署时不共享。客户端缓存策略应以 `expireAt` 与请求结果为唯一依据。

**N-13 分页不要自己算 `hasMore`。**
一律使用服务端返回的 `hasMore` 与 `pageSize`；`total` 是上游估算值，深页可能返回空列表，此时应按「已加载完」处理而非报错。

**N-14 账号相关接口的失败文案已做防枚举处理。**
「用户名或密码错误」不区分账号是否存在；也不要在客户端额外提示「该用户不存在」。

**N-15 密码规则只约束注册。**
登录不校验密码强度（避免存量账号无法登录）；注册要求 8-64 位且含字母与数字。

---

## 附：最小可用调用序列

```text
1. GET  /api/music/sources                                   // 音源列表
2. GET  /api/music/search?source=kuwo&keyword=周杰伦&page=1    // 搜索
3. GET  /api/music/url?source=kuwo&id=228908                 // 播放地址
4. GET  /api/music/lyric?source=kuwo&id=228908               // 歌词
5. GET  /api/music/mv?source=kuwo&id=228908&name=晴天&artist=周杰伦

登录：
6. POST /users/captoken            {}                        // -> data.token
7. GET  /users/captcha?token=<上一步token>&timer=<ts>          // 图片 + X-Captcha-Token
8. POST /users/loginpost           {username,password,captcha,token}

歌单：
9.  POST /users/mylist   {token, page:1, pageSize:50}
10. POST /users/addlist  {token, musicrid, name, artist, album, pic, source, mvid}
11. POST /users/delete   {token, musicrid, source}
12. POST /users/logout   {token}
```
