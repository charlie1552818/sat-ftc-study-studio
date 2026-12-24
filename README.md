# 卫星动力

在线访问地址：https://charlie1552818.github.io/sat-ftc-study-studio/?view=mockbank

卫星动力是围绕重写版滑行弧饱和感知强化学习卫星容错轨道跟踪主论文、全 9 张核心矢量插图、MATLAB 与 R 全套仿真制表代码以及全部 44 篇参考文献构建的交互式刷题工作台，仓库名为 `sat-ftc-study-studio`，采用暖纸黑墨与阳光海岸四主题设计。

## 题库规模与结构

- 总计 59 套卷、301 道原创题目，包含 171 道选择题、49 道交互式代码填空题与 81 道证明推导及文献分析解答题：
  - 主论文与报告分章卷 `M01` 至 `M06`：共 6 卷 58 题，完整覆盖摘要、滑行弧三大沉默思想、球坐标无线性化动力学与引理 1、定理 1 至定理 5 全步证明、S1 至 S4 全场景仿真、LP 下界、鲁棒性验证与结论局限。
  - 全篇九张插图专项卷 `M07` 与 `M08`：共 2 卷 25 题，覆盖 `fig1_concept` 至 `fig9_robustness` 全部 9 张图及各个子图，题干直接内嵌高清原图并支持放大查看。
  - MATLAB 与 R 全套代码卷 `C01` 至 `C07`：共 7 卷 83 题，涵盖 `CODE/` 下全部 36 个 MATLAB 文件与 13 个 R 绘图制表脚本，以高信息量交互式代码填空题与选择题为主。
  - 参考文献逐篇独立题库 `R01` 至 `R44`：共 44 卷 135 题，与最新参考文献顺序一一对应，包含新增的 8 篇滑行弧与主矢量核心文献。
- 每道题目下方内嵌对应的原文逐字摘录与高亮 PDF 截图，全库共 455 张高清 WebP 图件，9,008 条 KaTeX 公式均通过严格语法检查。
- 每道题目顶部和工具栏均配有“截图复制”按钮，可将题目、选项、题干插图与个人当前作答（不含答案与解析）渲染为高清 PNG 并直接写入系统剪贴板供随时粘贴。

## 客户端 AES-256-GCM 加密机制

- 未公开手稿、插图与参考文献高亮截图均保存在被 `.gitignore` 忽略的 `vault-source/` 目录中，不进入任何公开 Git 分支。
- `public/docs-enc/` 目录仅保存经 PBKDF2-SHA256 210,000 轮密钥派生与 AES-256-GCM 认证加密后的 `auth-check.enc`、`mock-exams.json.enc` 与 455 份 `.webp.enc` 密文文件。
- 访问页面后输入工作台访问密码，浏览器通过 Web Crypto API 在本地内存中完成解密并显示题目与图件；顶栏提供一键锁定功能。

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
