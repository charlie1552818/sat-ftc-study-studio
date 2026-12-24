# 卫星动力

在线访问地址：https://charlie1552818.github.io/sat-ftc-study-studio/?view=mockbank

卫星动力是围绕重写版滑行弧卫星容错轨道跟踪主论文、48 张术语出处高亮图、36 张数学符号出处高亮图、全 9 张 MATLAB 加 R 组装矢量插图、全套 MATLAB 与 R 仿真绘图代码以及 64 篇本地参考文献构建的交互式刷题工作台，仓库名为 `sat-ftc-study-studio`，采用暖纸黑墨与阳光海岸四主题设计。

## 题库规模与结构

- 总计 67 套卷、401 道原创题目，包含 253 道选择题、61 道交互式代码填空题与 87 道证明推导及文献分析解答题：
  - 主论文与报告分章卷 `M01` 至 `M06`：共 6 卷 58 题，完整覆盖摘要、滑行弧关机机制、球坐标无线性化动力学与引理 1、定理 1 至定理 5 全步证明、S1 至 S4 全场景仿真、LP 下界、鲁棒性验证与结论局限。
  - 全篇九张插图专项卷 `M07` 与 `M08`：共 2 卷 25 题，覆盖 MATLAB 细线 LaTeX 渲染并用 R 组装的 `fig1_concept` 至 `fig9_robustness` 全部 9 张图及各个子图，题干直接内嵌高清原图并支持放大查看与本地下载。
  - 术语出处高亮图专项卷 `T01` 至 `T04`：共 4 卷 48 题，与 48 张黄色高亮原页截图 `term_01` 至 `term_48` 一一对应，覆盖核心术语出处与旧稿替换对照，每张截图均可点击下载高清 PNG 原图到本地。
  - 数学符号出处高亮图专项卷 `S01` 至 `S03`：共 3 卷 36 题，与 36 张黄色高亮原页截图 `sym_01` 至 `sym_36` 一一对应，覆盖全稿式(1)至式(34)全部物理与控制符号的定义与一手出处。
  - MATLAB 与 R 全套代码卷 `C01` 至 `C08`：共 8 卷 99 题，100% 覆盖 `CODE/` 下全部 41 个 MATLAB 仿真与细线绘图脚本及 13 个 R 统计拼版脚本，以高信息量交互式代码填空题与选择题为主。
  - 参考文献逐篇独立题库 `R01` 至 `R44`：共 44 卷 135 题，引用覆盖全部 64 篇本地归档文献 PDF。
- 每道题目下方内嵌对应的原文逐字摘录与高亮 PDF 截图，每张截图均配有“下载原图”按钮，可将解密后的原图直接保存为本地 PNG 文件。
- 每道题目顶部和工具栏均配有“截图复制”按钮，可将题目、选项、题干插图与个人当前作答渲染为高清 PNG 并写入系统剪贴板，不含答案与解析。

## 客户端 AES-256-GCM 加密机制

- 未公开手稿、插图与参考文献高亮截图均保存在被 `.gitignore` 忽略的 `vault-source/` 目录中，公开 Git 分支仅保留加密产物。
- `public/docs-enc/` 目录保存经 PBKDF2-SHA256 210,000 轮密钥派生与 AES-256-GCM 认证加密后的 `auth-check.enc`、`mock-exams.json.enc` 与全部 `.webp.enc` 密文文件。
- 访问页面后输入工作台访问密码，浏览器通过 Web Crypto API 在本地内存中完成解密并显示题目与图件，顶栏提供一键锁定功能。

## 本地加密、构建与发布命令

```powershell
npm install
$env:SAT_FTC_STUDY_PASS = '<your-workbench-password>'
npm run encrypt:vault
Remove-Item Env:\SAT_FTC_STUDY_PASS -ErrorAction SilentlyContinue
npm run verify:data
npm run build
npm run preview
npm run deploy
```
