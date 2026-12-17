# k7opi.github.io

Musify 音乐播放器前端，部署地址：<https://k7opi.github.io>

## 目录结构

- `musify/`：Musify 项目源码（React + TypeScript + Vite）
- 仓库根目录静态文件（`index.html`、`assets/`、`favicon.svg`、`.nojekyll`）：`musify/` 的生产构建产物，由 GitHub Pages 从 `master` 分支根目录直接托管
- `.github/workflows/deploy.yml`：当 `musify/` 源码变更时自动执行 `npm ci`、`npm run build` 并将构建产物发布到仓库根目录

## 本地开发

```bash
cd musify
npm install
npm run dev
npm run build
```

## 手动发布

```bash
cd musify
npm ci
npm run build
cd ..
rm -rf index.html assets favicon.svg .nojekyll
cp -R musify/dist/. .
```
