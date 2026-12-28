# YouDub Desktop 0.1.8 私有定制存档

基于 [YouDub Desktop v0.1.8](https://github.com/liuzhao1225/YouDub-Desktop/releases/tag/v0.1.8)，上游提交见 build.json。这里保存修改过的代码、页面和工作流定义。上游许可及第三方声明随附。

## 当前功能

- 启动直接进入一键发布，仍可切换到工作台。账号矩阵按小组保存平台选择，投稿专用 Edge 使用直连。
- 发布动态可展开来源链接、删除记录和重试。重试跳过已提交的平台，回执不明时请先核对稿件。
- 授权视频可选择有无标题栏。支持多种标题区域检测、OCR 增强、表情纠错与相同画面复用。无标题栏时不加标题遮罩。
- 本地原创和授权视频均可选择 AI 配音。开启时使用视频配音模板、保留背景音和中文字幕，配音成片另存。使用原声音色前请确认已获授权。
- YouTube 下载使用 yt-dlp 和独立 Firefox 配置，与投稿账号分开。视频号仍可能需要人工核对声明或回执。

## Windows x64 恢复步骤

1. 安装相同版本的桌面端，完成环境初始化后退出程序。备份现有安装及数据。其他版本需要逐项合并，尤其是桌面入口和带版本号的前端脚本。
2. 将 resources 和 QuickPublish 按相对路径合并到安装目录，保留已有数据。仅在缺少 QuickPublish/sources.json 时用空对象 {} 初始化。
3. 在 QuickPublish 目录准备 Node.js 24 的 node.exe，并执行 npm install playwright@1.62.1。系统需安装 Edge、Windows OCR 和 Microsoft Visual C++ x64 运行库。确认 FFmpeg 和 ffprobe 已由 YouDub 初始化。
4. 在 YouDub 的 runtime/venv 环境中安装 yt-dlp==2026.12.12 和 yt-dlp-ejs==0.9.0。将 Mozilla 官方 Firefox 完整程序放到 runtime/youtube-firefox，确认 firefox.exe 位于该目录下。使用一键发布页的「登录 YouTube」建立本机专用会话。
5. 恢复 workflow.json，核对工作流 ID 为 user.authorized-shorts-zh。dubbing-template.json 是内置 youdub.dubbing 的参考快照，若内置模板完好则无需覆盖。配音功能另需 Demucs 和 VoxCPM2。配置翻译服务、Whisper 和所需模型。
6. 重新创建账号小组，登录对应平台，先用「只预览」或「生成预览」检查画面、字幕和音轨。新机器不会自动恢复历史投稿回执，请先核对已发布内容。

本存档不包含登录信息、密钥、任务数据库、视频、运行日志、浏览器配置、模型或程序二进制文件。请保持仓库私有。
