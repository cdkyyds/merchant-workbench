# 超级工作台 · 客户端版

同一个 `workbench` 项目，两种跑法：

| 形态 | 命令 | 说明 |
| --- | --- | --- |
| 网页（开发） | `yarn dev` | Vite 起 5190，`vite.config.js` 里的中间件负责 `/zzb-local`、`/zzb`、`/fy` 等 |
| 客户端 | `yarn electron` / 安装包 | Electron 主进程起本机服务，页面通过 `http://127.0.0.1:<随机端口>` 访问同一批接口 |

页面代码一行没改：`src/api/zzb.js`、`src/api/fy.js` 里还是相对路径 `fetch('/zzb-local/status')`、`fetch('/fy/...')`，
客户端下由主进程的本地服务接住，所以开发环境和客户端行为一致。

## 目录

```
electron/
  main.cjs     主进程：单实例、窗口、外链、启动本地服务、--server-only 联调模式、数据目录 IPC
  server.cjs   本地服务：/zzb-local /zzb /zzb-relay /zzb-mcp /fy /fy-session /fy-upload /llm/chat + 静态页
  store.cjs    本机数据目录：模型配置、秘钥、操作日志、客户端日志（30 天自动清理）
  preload.cjs  把 window.workbenchStore 注入页面（sandbox 下只走 IPC，不碰 Node）
  config.cjs   首页模式（local | remote）
  assets/      图标（electron-builder 打包用）
server/
  zzb-local.js 本机小尊宝发现：扫端口、读 %APPDATA%、拉起 exe（主进程和 Vite 共用）
  fy-upload.js 飞影 TOS 上传签名（主进程和 Vite 共用，浏览器侧不暴露 sk）
scripts/
  launch-electron.cjs  启动器：定位 electron 二进制 + 清理 ELECTRON_RUN_AS_NODE
app-home-mode.json     打包进 resources/config，决定加载本地页面还是 TOS 页面
```

## 本机数据目录（配置 / 秘钥 / 日志）

客户端每次启动，本机服务监听的是随机端口，页面 origin 每次都不一样，localStorage 也跟着换一套。
所以模型配置、飞影/小尊宝/晓风 token、操作日志都不放 localStorage，统一写在固定的数据目录：

```
%APPDATA%\super-workbench\data\      ← 实际目录（应用数据目录下）
├── state.json             模型配置 + 飞影/小尊宝/晓风 token（逐项加密）
├── logs/ops.json          操作日志：最多 500 条，保留 30 天
└── logs/client/YYYY-MM-DD.log   客户端运行日志：按天一个文件，保留 30 天
```

- 敏感值用 Electron `safeStorage`（Windows DPAPI）加密后保存；换电脑或换系统账户解不开，会按"未配置"处理，页面提示回模型页重填。
- 客户端启动时清理超过 30 天的操作日志和客户端日志文件；页面里"模型配置""操作日志"两页都能看到目录路径并直接打开。
- 浏览器里 `yarn dev` 没有客户端壳，自动退回 localStorage，行为和老版本一致。
- 模型请求被拒绝（401/403、Key 失效、模型名不存在、Base URL 连不上）时，页面弹出提示，点"去重新配置"跳到 `/model`，保存后立即生效。

## 两种首页模式

- `remote`（当前安装包）：加载 TOS 上的页面，`remoteUrl` 指向 `.../workbench/index.html`。改页面只跑 `yarn tos:web`，不升版本、不重装。
- `local`：加载安装包自带的 `dist`，断网可用。这种模式下改页面必须重打安装包。

改法（优先级从高到低）：

1. 环境变量 `WB_HOME_MODE=remote`、`WB_REMOTE_HOME_URL=https://...`
2. 打包后的 `resources/config/app-home-mode.json`
3. 源码里的 `app-home-mode.json`（当前是 `remote`）

远程页面不是直接 `loadURL` TOS，而是经过本地服务同源代理：这样页面里的 `/zzb-*`、`/fy` 才算本地接口，
不会被带到 TOS 域名上；顺带把 TOS 返回的 `Content-Type` 按扩展名纠正过来（TOS 有时给 `binary/octet-stream`）。
响应头 `X-WB-Home: local|remote` 可以用来确认当前走的是哪种模式。

## 本地运行

```bash
yarn install
yarn build            # 产出 dist
yarn electron         # 起客户端窗口（local 模式）
yarn electron:server  # 只起本地服务，不开窗口，方便 curl 联调
yarn electron:dev     # 配合 yarn dev 用，窗口直接加载 Vite 的 HMR 页面
```

`yarn electron:server` 会把端口写到 `%TEMP%\workbench-server.json`；客户端日志同时写 `%TEMP%\workbench-client.log` 和本机数据目录的 `logs/client/`（后者保留 30 天）。

```bash
curl http://127.0.0.1:<port>/zzb-local/status
```

## 打包

```bash
yarn win    # vite build + electron-builder --win --x64，产物在 release/
```

- 安装包：`release/super-workbench_0.1.0.exe`（92.6 MB）
- 自动更新清单：`release/latest.yml`
- 免安装目录：`release/win-unpacked/`

打包依赖的 electron-builder 二进制（winCodeSign / nsis）默认从 GitHub 拉，国内很慢，建议加环境变量：

```powershell
$env:ELECTRON_BUILDER_CACHE='C:\eb-cache'
$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
```

注意缓存目录别放在中文路径下（`rename ... Access is denied` 就是这里出的）。

## 发布到 TOS

工作台和小尊宝、飞影是三个项目。测试桶上的前缀也分开：`zzbtoolapp`、`fyToolApp`、`workbench`。工作台只调用小尊宝的 MCP，页面和安装包不放进 `zzbtoolapp/`。

```bash
yarn tos:web   # vite build + 上传页面 → tos://webtest2/workbench/
yarn tos:app   # 上传安装包 / latest.yml / blockmap → 同一个目录（版本号自动取 package.json）
```

远端结构（页面和安装包同目录，`update.cjs` 的 FEED_URL 和 `build.publish` 都指向这里）：

```
tos://webtest2/workbench/
├── index.html, assets/                ← 页面（remote 模式加载这里）
├── super-workbench_0.1.0.exe          ← 安装包
├── super-workbench_0.1.0.exe.blockmap
└── latest.yml                         ← 更新清单（客户端启动时对照）
```

公网地址：

- 页面：`https://webtest2.tos-cn-beijing.volces.com/workbench/index.html`
- 安装包：`https://webtest2.tos-cn-beijing.volces.com/workbench/super-workbench_0.1.0.exe`
- 更新清单：`https://webtest2.tos-cn-beijing.volces.com/workbench/latest.yml`

### 为什么不用 `electron-builder --publish always`

generic provider 是明文 HTTP PUT，TOS 需要签名，`--publish always` 会 403。
现在用 `tosutil` 上传（`yarn tos:app`），`latest.yml` 也一起传，后面接 `electron-updater` 时才能读到。

## 已验证（2026-11-25 本机实测）

| 检查项 | 结果 |
| --- | --- |
| `GET /`（local 模式，源码运行） | 200，`text/html`，`X-WB-Home: local` |
| `GET /assets/*.js` | 200，`text/javascript` |
| `GET /zzb-local/status` | `{"hasCredential":true,"loggedIn":true,"ready":true}` |
| `POST /zzb-relay/mcp` `get_app_status` | 返回真实 MCP 结果（`appVersion 2.6.0`） |
| `GET /fy/member/info`（假 token） | `{"code":20000,"msg":"用户不存在"}`，已进飞影业务层 |
| `GET /fy-session`（飞影没开） | `{"ok":false,"code":"FY_OFFLINE"}` |
| `GET /`（remote 模式，源码运行） | 200，`X-WB-Home: remote`，页面来自 TOS |
| `GET /assets/*.css`（remote 模式） | 200，`text/css`（MIME 被本地服务纠正） |
| 打包后的 `release/win-unpacked/超级工作台.exe --server-only` | 启动成功，端口写入 `%TEMP%`，`/`、`/zzb-local/status`、`/fy/member/info` 全部正常 |
| NSIS 安装包 | `release/super-workbench_0.1.0.exe` 92.6 MB 生成成功 |
| TOS 位置 | `tos://webtest2/workbench/`，与 `zzbtoolapp` 同级。已从小尊宝前缀下删掉误传的 `workbench/` |

## 注意

- 主进程会读 `%APPDATA%` 和小尊宝 leveldb 里的 Token，**不要**把这些内容写日志、也不要打进前端 bundle。
- 远程模式下页面由 TOS 提供，属于"可被远端更新"的代码，窗口必须保持 `contextIsolation: true`、`nodeIntegration: false`；
  页面拿不到 Node 能力，只能走本地服务的 HTTP 接口。
- `server/zzb-local.js` 里的小尊宝安装路径是 Windows 硬编码，跨平台需要另外适配。
- 启动统一走 `scripts/launch-electron.cjs`：它用 `require('electron')` 拿二进制路径（不依赖 `node_modules/.bin`），
  并清掉 `ELECTRON_RUN_AS_NODE`。从 VS Code / Cursor / 其它 Electron 终端里启动时这个变量会被继承，
  导致主进程里 `require('electron')` 拿不到 `app`，表现是启动即崩。
- 打包后 `server/` 走 `asarUnpack`，`electron/server.cjs` 动态 import 时会自动指向 `app.asar.unpacked`。
- 版本较新的 `tosutil` 不接受 `-exclude=*.gz`（报 `Invalid args "[.gz]"`），上传脚本已去掉该参数。

## 已知限制

- `yarn install` 时如果 `yarn dev` 还在跑，Windows 会占用 `node_modules/@esbuild/*`、`@rollup/*` 里的原生二进制，
  报 `EPERM: operation not permitted, unlink ...`。**先停掉 dev server 再装依赖**。
- 自动更新走的是 `electron/update.cjs` 里手写的检查（读 latest.yml → 弹窗 → 下载安装包 → 拉起安装程序），
  没有引入 `electron-updater`，所以 `latest.yml` 的 `files[].url` 必须是可直接下载的绝对/相对路径；
  当前 feed 指向 `.../workbench/latest.yml`，安装包放在同一个目录下。
- 窗口内的真实交互（点按钮、走授权流程）需要人工点一遍；自动化只验证到"本地服务 + 页面资源"。
