# 卫星动力

在线访问地址：https://charlie1552818.github.io/sat-ftc-study-studio/?view=mockbank

卫星动力是围绕卫星容错轨道跟踪主论文初稿与全部 36 篇参考文献构建的交互式刷题工作台，仓库名为 `sat-ftc-study-studio`，采用暖纸黑墨与阳光海岸四主题设计。

## 题库规模与结构

- 总计 42 套卷、156 道原创题目，包含 102 道选择题与 54 道证明推导及文献分析解答题：
  - 主论文初稿分章精研卷 `M01` 至 `M06`：共 6 卷 48 题，完整覆盖摘要、引言、四大技术空白、球坐标非线性建模、引理 1、定理 1 至定理 3 全步证明、S1 至 S4 仿真、固定低增益消融、等调节时间帕累托、30 次蒙特卡洛、PWPF 脉冲验证与结论局限。
  - 参考文献逐篇独立题库 `R01` 至 `R36`：共 36 卷 108 题，每一篇本地参考文献均独立成卷，包含 2 道选择题与 1 道深度解答题。
- 每道题目下方直接内嵌对应的原文逐字摘录与 PyMuPDF 精确坐标裁切的高亮 PDF 截图，共 283 张 WebP 高清截图，支持点击放大查看原图。
- 全题库 5,684 条 KaTeX 公式均通过严格模式语法检查。

## 客户端 AES-256-GCM 加密机制

- 未公开手稿与参考文献高亮截图均保存在被 `.gitignore` 忽略的 `vault-source/` 目录中，不进入任何公开 Git 分支。
- `public/docs-enc/` 目录仅保存经 PBKDF2-SHA256 210,000 轮密钥派生与 AES-256-GCM 认证加密后的 `auth-check.enc`、`mock-exams.json.enc` 与 283 份 `.webp.enc` 密文文件。
- 访问页面后输入工作台访问密码，浏览器通过 Web Crypto API 在本地内存中完成解密并渲染题目与高亮截图；顶栏提供一键锁定功能。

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

启动本地预览后，访问 `http://127.0.0.1:5186/?view=mockbank` 并输入访问密码即可进入刷题工作台。
