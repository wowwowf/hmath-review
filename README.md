# 高等数学 A1 期末复习 · 本地静态题库

纯本地的单页静态网站：没有登录、数据库、后台、部署配置、域名、HTTPS 或打印功能。只保留了四个板块：

- **卷面顺序**：按老师《高等数学 A1 复习题》的卷面顺序逐题排列，答案与过程默认折叠。
- **知识点 / 题型**：知识点多选取并集、解题方法多选取并集；两者与关键词之间取交集。关键词搜索覆盖知识点名称、方法名称、OCR 题干、答案和过程。
- **知识点手册**：按教材章节读每个知识点的定义，例如映射、函数、极限、导数、定积分等；手册内可按概念或定义文字搜索，并能一键跳到该知识点的相关题目。
- **错题本**：仅把 `question_id` 字符串保存在本机浏览器的 `localStorage`，key 为 `hmath_wrong_ids`。不保存题目、答案或时间，不做登录、导入导出、云同步。

## 本地预览

在本目录（`index.html` 所在目录）打开终端：

```powershell
python -m http.server 8000
```

然后在浏览器打开 <http://localhost:8000>。不要直接双击 `index.html`：在 `file://` 下，浏览器的 fetch 和 localStorage 行为可能不一致。

如果 `python` 不可用，可在已安装 Node.js 的机器上用任意本地静态服务器，例如 `npx http-server -p 8000`；本项目本身不需要 `npm install`，也没有构建步骤。

停止服务器：在终端按 `Ctrl+C`。

知识库的公式由随站点一起保存的本地 KaTeX 渲染，不连接 CDN。首次打开不依赖网络。

## 发布到 GitHub Pages（公开访问）

仓库已准备好直接作为 GitHub Pages 的根目录使用，不需要构建命令或 GitHub Actions。`.nojekyll` 让 GitHub 按普通静态文件原样发布，`.gitignore` 已排除本地权限诊断目录和临时目录。

1. 在 GitHub 新建公开仓库后，在本目录把远端地址设为你的仓库（把下面的用户名、仓库名换成实际值）：

   ```powershell
   git remote add origin https://github.com/你的用户名/你的仓库名.git
   git push -u origin main
   ```

2. 打开仓库页面：**Settings → Pages**。
3. 在 **Build and deployment** 中选择 **Deploy from a branch**。
4. Branch 选择 `main`，目录选择 **/ (root)**，点击 **Save**。
5. 等待部署完成后，页面会给出网址：
   - 普通仓库 `仓库名`：`https://你的用户名.github.io/仓库名/`
   - 仓库名为 `你的用户名.github.io`：`https://你的用户名.github.io/`

这是公开可访问的静态页面；任何拿到链接的人都能查看，仓库为 Public 时源码也可被查看。错题本仍只保存在每位访问者自己的浏览器 `localStorage` 中，不上传、不同步。上传前可运行 `git status --short` 确认 `.dsh-acl-reports` 没有被列为待提交文件。

## 目录

```text
.
├─ index.html
├─ assets/
│  ├─ css/app.css
│  ├─ js/app.js
│  └─ vendor/katex/      本地 KaTeX、字体与许可证
├─ data/
│  ├─ questions.json     题目数据
│  └─ tags.json          知识点 / 解题方法受控词表
├─ images/questions/     q001.webp … q142.webp
├─ tools/validate-data.mjs
└─ README.md
```

没有 `ppt.json`、PPT 页面、PPT 资源或相关导航。

## 内容范围与口径

- 知识范围严格限制在同济大学数学科学学院《高等数学 第八版 上册》与义务教育数学内容：第一章函数与极限、第二章导数与微分、第三章微分中值定理与导数的应用、第四章不定积分、第五章定积分、第六章定积分的应用、第七章微分方程，以及上册附录Ⅰ的初等数学内容。
- 没有下册内容（向量代数与空间解析几何、多元函数微积分、重积分、曲线与曲面积分、无穷级数等）。
- 知识点按教材“节”建立，章只作分组；带 `*` 的节次仍属于上册，一并列入词表。上册附录Ⅰ（三角公式、反三角函数、极坐标、参数方程、行列式）单列，不凭空造“义务教育”标签。
- 题型以**解题方法**为准，不用选择题/填空题等形式来分类。为了覆盖概念填空题，相对此前词表补充了 3 个基础辨析方法标签（`M-BAS-01`～`M-BAS-03`）和“幂指函数极限（取对数法）”（`M-LIM-13`）；仍全部在 `data/tags.json` 受控词表中，题目只引用词表 ID。
- 题目以老师复习卷为主，按卷面原编号排序：第 22 题原卷只列 `(1)(2)(7)(8)(9)(10)(11)(12)(15)(16)(17)(18)`；第 31 题只列 `(1)(2)(3)(5)(6)(7)`；第 32 题只列 `(1)(2)(3)(4)(6)`。缺失编号没有擅自补造。
- 共 **142 道**独立小题，先按“最小可独立作答的小题”拆分；`question_id` 为 `q001`～`q142`，以后新增从 `q143` 起，永不复用旧 ID。`source_page` 是原复习题 PDF 的物理页（一题跨页时取起始页）。

## 数据约定

`data/questions.json` 顶层为 `{ schema_version, paper_title, questions: [...] }`。每道题的字段：

| 字段 | 含义 |
|---|---|
| `question_id` | 稳定 ID，`q` + 三位以上数字 |
| `display_no` | 卷面展示题号，如 `1(11A)`、`22(15)` |
| `paper_order` | 卷面顺序，整数，决定所有列表的排序 |
| `knowledge_tag_ids` | 知识点 ID 数组，只能取 `tags.json` 里的条目 |
| `method_tag_ids` | 解题方法 ID 数组；必须等于 `process[].method_tag_ids` 的并集 |
| `answer` | 文本 + LaTeX 的答案 |
| `process` | 非空数组：每项 `{ method_tag_ids, content }`；多项表示一题多解 |
| `question_images` | 题目图片相对路径数组（本题库每题一张，宽度 1200px WebP） |
| `figure_images` | 可选图形图片，目前均为 `[]` |
| `ocr_text` | 人工看图校对后的题干（含 LaTeX），用于搜索；不存放答案 |
| `source_page` | 复习题 PDF 的物理页码（从 1 起） |

没有审核状态、难度、发布状态等字段。答案和过程只存文本 + KaTeX 兼容 LaTeX（行内 `$...$`、独立 `$$...$$`），不是图片。

`data/tags.json` 里每个知识点条目除了 `id`、`label`，还有 `definition`：同样用文本 + LaTeX 编写，用 `**关键词**` 作强调，供“知识点手册”渲染。定义覆盖词表中的全部 56 个知识点（包括当前没有关联题目的章节，手册中会显示“暂无相关题”）；解题方法词表不需要定义字段。

### 关于题目图片

原复习题 PDF 的题干后面印有老师给的括号答案。为了遵守“答案默认折叠”，不能直接把带括号答案的整页原图当题图。因此本题库的题目图片是用本机无头 Edge 将校对后的题干（即 `ocr_text`）用本地 KaTeX 重新排版后截取的 1200px WebP **题目图**——图中只有题号和题干，没有答案，也没有网络水印。`ocr_text` 同时作为可搜索文本保存。若你需要换回原始扫描图，请自行裁图并覆盖 `images/questions/<question_id>.webp`，同时检查裁图中确实没有带入参考答案。

### 内容校验建议

卷子里的参考答案已经逐题与独立计算核对；仍建议按原计划对重点题做人工抽检。显示答案前本站不会替用户“保证”正确，页面页脚也标注了“由 AI 整理供复习参考”。

```powershell
node tools/validate-data.mjs
```

校验内容：JSON 可解析、字段齐全、题号唯一、题型并集规则、标签都在受控词表、图片文件存在、无审核状态字段。

## 以后加题

1. 把新题的 WebP 图放到 `images/questions/q143.webp`（按现有顺序取下一个未用过的 ID；宽度约 1200px）。
2. 打开 `data/questions.json`，在 `questions` 数组中加入一条，沿用上表字段；`source_page` 填原卷页码，`paper_order` 调到需要的卷面位置（可以调整别人的顺序数字，但不要改任何已有 `question_id`）。`figure_images` 没有就写 `[]`。
3. 标签只能从 `data/tags.json` 的 `items[].id` 里选；若现有词表确实不够，先在 `tags.json` 的对应组内新增一个稳定的条目 ID、名称和 `definition`（知识点才有），再引用它，不要在题目里写自由文本标签。
4. 保存后刷新浏览器即可；无需后台、构建或数据库。可以运行 `node tools/validate-data.mjs` 自检。

错题本只保存 ID。若删除/改动了某道题，格式不合法的旧 ID 在页面加载时会被忽略；同一台电脑、同一浏览器、同一地址（如 `http://localhost:8000`）下保留。清浏览器站点数据、换端口/换浏览器或换设备都可能使错题本为空，这是设计内行为。

## 词表来源

教材章节名称按高教社《高等数学 第八版 上册》（ISBN 9787040589818）的公开目录核对：

- [高等教育出版社商城图书页](https://mall.hep.com.cn/goods-46770.html)
- [全国大中专教材网络采选系统目录](https://aijiaocai.com/textbook/details?textbook_id=4282448)

受控词表的 `schema_version` 目前为 1。标签 ID 一经启用不应随意改名或复用；需要新增时在数组中追加即可。知识点的 `definition` 是依据教材定义整理的精简释义，不是教材原文；有疑问时以纸质教材为准。
