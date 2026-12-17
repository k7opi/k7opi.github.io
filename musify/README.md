# Musify

严格依据 [`API-CLIENT.md`](./API-CLIENT.md) 对接后端的响应式音乐网站前端。界面采用中性暗色与扁平层级，信息以歌曲、歌手、专辑、播放操作和状态为主，不使用渐变、玻璃拟态、发光装饰、斜体与英文装饰文案。

## 运行

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # 类型检查 + 生产构建，输出到 dist/
npm run preview   # 预览构建产物，默认 http://localhost:4173
npm run typecheck # 仅类型检查
```

技术栈：React 18、TypeScript、Vite 6、lucide-react、原生 CSS。

## 功能

- **发现**：今日主打歌曲（播放、收藏）、热歌榜前五、专辑入口、新歌榜与抖音热歌（均展示 5 首）。
- **搜索**：关键词搜索、音源切换（元数据来自 `/api/music/sources`）、结果分页（只信服务端 `hasMore`）、加载更多、频控冷却、空态与错误重试。
- **榜单**：热歌 / 飙升 / 新歌 / 抖音热歌，前三名卡片与完整榜单，播放全部、随机播放。
- **专辑**：按「歌手 + 专辑」归并榜单曲目，支持分页展示与专辑详情；详情页可播放收录歌曲并搜索完整专辑。
- **播放器**：
  - 播放 / 暂停、上一首 / 下一首、拖动进度、音量与静音、列表循环 / 随机 / 单曲循环；直链内存缓存、提前失效、失败刷新一次、`4030` 版权受限标记、`isFragment` 试听片段提示。
  - 加载时在固定尺寸的图标叠层中显示旋转图标，播放 / 暂停按钮位置保持稳定；时间占位符不换行。
  - 上一首始终切换歌曲：列表循环与单曲循环按队列前后移动，随机播放选择其他可播放歌曲；不会因播放超过 3 秒而重播当前歌曲。
- **正在播放列表**：
  - 底部播放条提供列表图标按钮（桌面在右侧控制区，移动端在迷你播放器操作区）展开播放列表。
  - 支持点击切歌、删除单曲、清空列表；清空后停止播放并收起播放器。
  - 单击任意歌曲（搜索、榜单、专辑、歌单、首页卡片）会将该歌曲插入到当前播放歌曲之后并立即播放，不整体替换队列；已在队列中的歌曲会移动到当前歌曲之后。
  - 仅“播放全部”或“随机播放”会整体刷新播放列表。
- **正在播放**：桌面右侧抽屉、移动端全屏页；歌词与进度同步、点击歌词跳转进度，矮视口自动切换为紧凑横向布局。
- **MV 播放**：按 `/api/music/mv` 获取 mp4 直链，在歌曲行（有 `mvid` 时显示 MV 图标）与正在播放页的“播放 MV”打开弹窗播放；打开时暂停当前音乐；版权受限或无直链时展示接口返回的原因。
- **账号**：验证码登录（一次有效、失败后自动刷新、`4029` 冷却倒计时）、`loginstatus` 静默校验、凭证滑动续期、退出登录清理本地状态；登录弹窗提供“注册新账号”入口。
- **注册**：独立 `#/register` 页面；用户名、邮箱、邮箱验证码、密码、确认密码前端校验，邮箱格式校验通过后才能调用 `/users/getMailCode` 并进入 60 秒重发倒计时；提交 `/users/registerpost`，字段级错误定位到对应输入框，`4090` / `4029` 展示接口文案；注册成功后展示成功页并可前往登录。
- **我的歌单**：
  - 首次进入（登录后）获取第一页（100 首）并写入内存缓存；页面切换复用缓存，不重复请求，也不丢失已加载内容。
  - “加载更多”按 `hasMore` 追加下一页并去重；只有点击刷新按钮才从第一页重建缓存。
  - 随机播放 / 播放全部只使用当前已加载到内存缓存中的歌曲；加载更多后再次播放即会使用更新后的列表。
  - 收藏 / 取消收藏直接更新内存缓存（含总数），不触发歌单重新请求；未登录点收藏会在登录成功后自动补收藏。
- **响应式**：桌面侧边栏 + 底部停靠播放器；≤960px 切换为顶部栏、底部标签栏与停靠在标签栏上方的迷你播放器；队列面板在移动端为底部弹出层。

## 接口对接

| 主题 | 位置 | 说明 |
| --- | --- | --- |
| 基础地址与代理 | `src/api/client.ts`、`vite.config.ts` | 开发走 Vite 同源代理；生产默认直连线上接口 |
| 响应信封 | `readEnvelope` / `ApiError` | 先判断响应体 `code`，兼容 HTTP 404 / 5xx 与网关非 JSON 页面 |
| 登录凭证 | `src/contexts/AuthContext.tsx` | 只放在请求体 `token` 字段；响应出现 `data.token` 即覆盖本地旧值（滑动续期） |
| 凭证失效 | `sessionEvents` | `4011` / `4012` 清除本地凭证；`4010` 保留凭证并打开登录框 |
| 验证码 | `fetchCaptchaImage`、`LoginModal.tsx` | 先判断 `Content-Type`，SVG 用 Blob URL 渲染；一次一用，失败后重走 `captoken + captcha` |
| 搜索 | `src/pages/SearchPage.tsx` | 分页去重、深页空列表视为加载完毕；`4029` 冷却期间禁用重试，不自动重试 |
| 播放直链 | `src/contexts/PlayerContext.tsx` | 仅内存缓存；失败强制刷新一次，不无限重试 |
| 播放队列 | `PlayerContext`、`src/components/QueuePanel.tsx` | 单击插播、整体刷新、删除单曲、清空队列 |
| MV | `getMvUrl`、`src/contexts/MvContext.tsx` | `GET /api/music/mv`，以 `mvid` 作为 `id`，请求 `source` 与 `musicrid` 成对使用 |
| 注册 | `getMailCode`、`registerPost`、`src/pages/RegisterPage.tsx` | 验证码 60 秒冷却；字段名使用 `password`；按 `data.field` 映射服务端校验错误 |
| 歌单 | `AuthContext` | `addlist` / `delete` 成对回传 `musicrid + source`；`4090` 友好提示并写入本地缓存，`4004` 提示歌曲不在歌单 |
| 歌词 | `src/hooks/useLyrics.ts` | 直接使用结构化 `lines`，不解析 LRC；同时间戳多行共同高亮 |

## 环境变量

复制 `.env.example` 为 `.env` 按需填写：

```bash
# 留空：开发环境走 Vite 同源代理；生产构建直连线上接口。
# 生产环境如需反向代理，可设置为代理地址（如 /backend 或 https://your-proxy.example.com）。
VITE_API_BASE_URL=

# 仅开发/预览代理使用，默认指向 API-CLIENT.md 中的线上服务。
VITE_DEV_PROXY_TARGET=https://musicplayer-261259-9-1300751866.sh.run.tcloudbase.com
```

## 部署注意

- 路由为 URL Hash（如 `#/search?q=周杰伦&source=kuwo`、`#/register`），静态托管无需额外回退配置。
- 后端 CORS 按请求 `Origin` 反射，部署域名需可访问线上 API。
- 后端未在 CORS 中暴露 `X-Captcha-Token` 响应头：开发代理同源时可读取；跨域直连时回退使用 `/users/captoken` 返回的 token（当前两者一致）。若后端调整两者关系，建议生产环境使用同源反向代理并设置 `VITE_API_BASE_URL`。
- 播放直链与 MV 直链多为第三方 CDN 的 `http://` 地址；HTTPS 页面下会自动尝试升级为 `https://`，个别 CDN 不支持 TLS 时在播放器 / MV 弹窗内显示失败原因。
- 注册流程需要真实的邮箱验证码；项目中没有绕过服务端验证的逻辑，联调时请使用可收信的邮箱调用 `/users/getMailCode`。

## 目录

```text
src/
  api/client.ts            # 接口封装（音乐/账号/歌单/MV/注册）、信封解析、超时、滑动续期、凭证失效广播
  contexts/               # 轻提示、曲库榜单与专辑、账号与歌单缓存、播放器队列、MV 弹窗
  hooks/useLyrics.ts      # 歌词请求与缓存
  router.ts               # Hash 路由（含 #/register）
  components/             # 侧边栏/顶栏/移动导航、播放器、正在播放、播放列表、MV、登录弹窗、歌曲行与卡片
  pages/                  # 发现、搜索、榜单、专辑、专辑详情、我的歌单、注册
  styles/                 # base / components / layout / pages / responsive
```
