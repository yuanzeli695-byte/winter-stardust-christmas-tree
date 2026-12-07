# 冰蓝星尘圣诞树 · Winter Stardust Christmas Tree

一场用 Three.js 绘制的 3D 圣诞冬夜演出。五幕序幕从银河封面、花瓣爱心和手写信笺走到星核落地，点亮 24 层星尘树、极光、垂柳烟花与珠光气球。树旁有玫瑰金留声机、八个可拆封的冬景礼盒，以及可以点击互动的雪地小动物。

## 本地运行

使用 Python 3.12 和支持 WebGL2 的图形环境。在项目根目录运行以下命令，终端会给出本地地址，可用当前版本的 Chrome、Edge 或 Firefox 打开。

```sh
python main.py --serve-only
```

Windows 上可选全屏桌面版。首次安装 PyQt6-WebEngine 需要联网，安装后本地演出资源可离线加载。

```powershell
py -3.12 main.py --install-desktop
py -3.12 main.py
```

点击 **♥ Tap to open** 开始，序幕中可按 `Esc` 直达圣诞树。鼠标拖动或滚轮可微调视角。右下角星芒菜单有换色、换景、播放、音量和全屏控件。

| 按键 | 操作 |
| --- | --- |
| `S` | 轮换极夜雪谷、冰镜星海、雾凇冬林 |
| `T` / `A` / `P` | 轮换树色、极光和配色套装 |
| `F` / `B` | 放烟花或放飞气球 |
| `R` / `Shift` + `R` | 重播圣诞树或回到五幕序幕封面 |
| `M` / `N` / `-` / `+` | 静音与恢复、下一首、调整音量 |
| `H` / `G` | 纯景模式、显示或隐藏礼盒 |
| `←` / `→` / `Esc` | 翻看或收起礼盒相框 |

## 本地自定义

- 礼盒默认展示八张程序生成的冬景卡片。可将自己的 JPG、JPEG、PNG 或 WebP 放入 `assets/photos/`，重启后按文件名自然排序读取前八张。卡片寄语可在 `src/memories.js` 修改。
- 默认播放内置合成八音盒。可把自己的 MP3 或 M4A 放入 `assets/music/`，程序会扫描音频。需要指定歌名、顺序时，可在本地选用 `assets/music/manifest.json`，例如 `[{"track":1,"title":"Winter Song","artist":"Composer","file":"01 Winter Song.mp3"}]`。桌面播放器若缺少 AAC 解码，可为 M4A 在 `assets/music/compat/` 放置同名 MP3。
- 序幕文案集中在 `src/prologue.js`，圣诞落款在 `main.js`，隐藏祝福语在 `src/overlay.js`。添加到 `assets/photos/` 和 `assets/music/` 的本地文件，包括自定义歌单，会被 Git 忽略。
- 在本地地址加 `?inspect=1` 可使用 `christmasShow.status()` 和 `christmasShow.seek(seconds)` 检查演出。`quality=high`、`quality=medium` 或 `quality=low` 可固定画质。

## 许可

项目原创代码与冬景卡片使用 [MIT 许可](LICENSE)。Three.js r180 保留其 [MIT 许可](vendor/three/LICENSE)。Great Vibes 字体保留 [SIL Open Font License 1.1](assets/GreatVibes-OFL.txt)。
