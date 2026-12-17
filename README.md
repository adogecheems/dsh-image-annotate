# dsh-image-annotate

在 DSH 的输入框里给图片做标注：点一下草稿图片的缩略图打开标注界面，画完点「应用」，草稿里的原图会换成标注后的图。

![标注界面示意](docs/preview.svg)

## 安装

需要 DSH Web 版，`>=0.2.2-rc.5 <0.3.0`（在 `0.2.2-rc.5` 上测试）。没有构建步骤，装完自动启用，不需要配置。

```sh
dsh plugin --profile web add github:adogecheems/dsh-image-annotate
```

固定版本：

```sh
dsh plugin --profile web add github:adogecheems/dsh-image-annotate#v1.0.2
```

本地目录或 `npm pack` 出来的包也能装。dsh.so 审核通过后，插件页的「发现」里也能搜到。

卸载：

```sh
dsh plugin --profile web remove @adogecheems/dsh-image-annotate
```

## 用法

1. 把图片上传到输入框。
2. 点图片缩略图，进入标注界面。
3. 选工具（画笔、箭头、矩形、椭圆）、颜色和粗细，直接在图上拖。撤销、重做、清除在工具栏上，每张图各记一份。
4. 点「应用」。草稿里的原图会换成 `原文件名-annotated.png`。
5. 关闭、按 Esc 或点图片外空白：放弃标注，草稿不变。

触屏双指捏合缩放、双指拖动平移；电脑滚轮缩放、按住中键拖动平移，最高 8×。

## 说明

- 只对输入框草稿里的图片生效，已发送的图片还是普通预览。
- 应用时只替换标过的图片，并按会话的附件限制编码：优先 PNG，超出时换 WebP/JPEG 并缩小，长边最大 4096 px。
- 多张图片一起用时顺序不变；如果草稿里还混着别的文件，标好的图会排到文件后面。
- 动图会被压成第一帧。
- 绘制只能用鼠标、手指或触控笔，键盘可以操作按钮。
- 标注都在浏览器里完成，点「应用」才会把标注图作为普通附件上传。

## 已知问题

插件依赖当前 Web 客户端的草稿缩略图 DOM 和会话附件接口，这些不是公开 API。DSH 升级如果改了它们，标注入口会失效，图片退回普通预览，不会破坏草稿。遇到问题请带上 DSH 版本和浏览器控制台报错提 issue。

预览打开时不能新增图片；没有旋转、裁剪、文字工具。

## 开发

`client.js` 是全部逻辑，`index.js` 是 Host 占位，`cordis.patch.yml` 插入 `image-annotate` 行。改完执行 `node --check client.js` 检查语法，本地调试直接 `dsh plugin --profile web add /path/to/dsh-image-annotate`，刷新页面生效。

发版：改 `package.json` 版本和 `CHANGELOG.md`，打 tag、建 Release，再到 <https://www.dsh.so/zh/submit/> 提交仓库。

## License

MIT
