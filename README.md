# YouDub Desktop 0.1.8 私有定制存档

基于 [YouDub Desktop v0.1.8](https://github.com/liuzhao1225/YouDub-Desktop/releases/tag/v0.1.8)，上游提交见 build.json。这里保存本机修改过的代码、页面和工作流定义。上游许可及第三方声明随附。

## 恢复

1. 安装相同版本 Windows x64 桌面端，完成环境初始化后退出程序。先备份现有文件。其他版本需逐项合并，尤其是 resources/web-dist/assets 的带版本号脚本。
2. 将 resources 和 QuickPublish 按原有相对路径合并到安装目录。保留本机已有的数据、模型和登录环境。
3. QuickPublish 依赖 node.exe、yt-dlp.exe 和 Playwright 1.62.1。请从可信来源准备两个程序，并在该目录执行 npm install playwright@1.62.1。浏览器使用 Microsoft Edge。需要 Windows OCR、FFmpeg 和 ffprobe。新环境若缺少 sources.json，使用空对象 {} 初始化，不要覆盖原文件。
4. 在工作流管理中恢复 workflow.json，核对 ID 为 user.authorized-shorts-zh。重新配置翻译服务并登录平台。先用预览核对标题、字幕和封面。
5. 一键发布包含原创和授权翻译流程。投稿回执不明确时先检查平台记录，避免重复提交。视频号自动回执仍需验证。

存档不包含登录信息、密钥、任务数据库、视频、运行日志、账号浏览器目录、模型或二进制运行环境。保留私有可见性。
