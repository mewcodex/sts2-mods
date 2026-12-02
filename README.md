# 杀戮尖塔 2 模组下载

[打开下载页](https://mewcodex.github.io/sts2-mods/)

静态页面由 GitHub Pages 从 `main` 分支根目录发布。各模组的版本与下载地址维护在 `index.html`。杀戮尖塔2：盟约与东尼算法链接到各自仓库的版本发布，永世沙漏的安装包位于[角色页面](aeonglass/)目录，其余安装包附在本仓库的 [v0.114.0 下载包](https://github.com/mewcodex/sts2-mods/releases/tag/sts2-v0.114.0)。

## 卡牌编辑器

[打开卡牌编辑器](https://mewcodex.github.io/sts2-mods/editor/)。编辑、导入和导出在浏览器内完成。分享代码包含当前卡牌的设置和本地上传的图片。

编辑器静态文件位于 `editor/`。本地预览可在仓库根目录运行 `python -m http.server 8763`，再访问 `http://127.0.0.1:8763/editor/`。卡图与名称索引来自原版 v0.114.0 实机枚举的 718 张卡牌，支持按名称、ID 和牌池搜索。卡框和提示框参考 DownfallConpendium2，主菜单背景沿用 Spire Codex 存档的原版静态背景。原版素材版权归 Mega Crit。

## 尖塔猜牌

[打开尖塔猜牌](https://mewcodex.github.io/sts2-mods/guesser/)。题库来自原版 v0.114.0 的图鉴可见卡牌，共 716 张、1,394 个可猜形态。类别取原版图鉴分页，一张牌可以出现在多个分页。颜色按 `VisualCardPool` 的配色分类。费用和关键词按图鉴形态取值，状态与资源及描述动作从简体中文牌面归纳。进入页面即可自由猜牌，猜中后可换题。
