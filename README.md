# 冰蓝星尘圣诞树 · Winter Stardust Christmas Tree

一场用 Three.js 绘制的 3D 圣诞冬夜演出。点开银河封面，花瓣爱心、玻璃祝福卡和手写信笺会带你走到星核落地。接着是 24 层星尘树、体积极光、垂柳烟花与珠光气球。雪地里还有玫瑰金留声机、八个可拆封的冬景礼盒和可点击互动的小动物。

[效果展示](#效果展示) · [获取文件](#获取文件) · [运行演出](#运行演出) · [玩法与快捷键](#玩法与快捷键) · [换照片和音乐](#换照片和音乐) · [常见问题](#常见问题)

## 效果展示

「冰镜星海」是这一版演示的主场景。星尘树、极光和烟花倒映在冰面上，视频还展示了联动配色、留声机、两只游戏截图礼盒和雪原动物互动。

[下载 1080p 演示视频](showcase/winter-stardust-ice-lake.mp4) · [查看 20 张精选截图与视频时间索引](showcase/README.md)

![冰镜星海全景与冰面倒影](showcase/screenshots/59.webp)

| 星尘树点亮 | 珠光气球升空 |
| --- | --- |
| [![星尘树点亮与冲天光柱](showcase/screenshots/11.webp)](showcase/screenshots/11.webp) | [![珠光气球升过冰湖](showcase/screenshots/13.webp)](showcase/screenshots/13.webp) |
| **礼盒开启动画** | **驯鹿互动** |
| [![礼盒冰晶相框展开](showcase/screenshots/41.webp)](showcase/screenshots/41.webp) | [![冰湖驯鹿点头与发光鹿角](showcase/screenshots/46.webp)](showcase/screenshots/46.webp) |

## 获取文件

在 GitHub 仓库页面点击 **Code → Download ZIP**，完整解压，再把终端切换到包含 `main.py`、`src/` 和 `assets/` 的那一层。Windows 默认解压目录通常叫 `winter-stardust-christmas-tree-main`。也可以用 Git 克隆：

```sh
git clone https://github.com/yuanzeli695-byte/winter-stardust-christmas-tree.git
cd winter-stardust-christmas-tree
```

推荐 **Python 3.12**。浏览器方式需要支持 WebGL2 的现代浏览器和显卡驱动。Three.js、字体和冬景卡片已随项目提供，无需安装 Node.js 或编译。公开版默认展示冬景卡片，音乐使用程序合成的八音盒。

## 运行演出

### 浏览器版

在项目目录打开终端。Windows PowerShell 执行：

```powershell
py -3.12 --version
py -3.12 .\main.py --serve-only --port 8765
```

macOS 或 Linux 执行：

```sh
python3 --version
python3 main.py --serve-only --port 8765
```

等终端打印 `Christmas tree show:` 后，用 Chrome、Edge 或 Firefox 打开 [本机播放地址](http://127.0.0.1:8765/)。演出期间保持终端开着，结束后在终端按 `Ctrl+C` 停止服务。服务只监听本机。固定端口方便浏览器下次继续读取同一站点的礼盒进度。

请通过 `main.py` 启动服务。直接双击 `index.html` 会以 `file://` 打开，浏览器可能拦截模块加载，照片和歌单接口也需要本地服务。

### Windows 全屏桌面版

在同一个项目目录里，首次启动前运行下面两行。第一行会联网安装 PyQt6-WebEngine 到项目的 `.runtime/`，安装成功后才执行第二行并打开应用窗口。

```powershell
py -3.12 .\main.py --install-desktop
if ($LASTEXITCODE -eq 0) { py -3.12 .\main.py }
```

看到终端里出现 `127.0.0.1` 后，等全屏封面弹出。这个地址供桌面窗口读取本机资源。依赖准备好后，下次只需运行 `py -3.12 .\main.py`，完整克隆或解压的项目即可离线播放。

## 玩法与快捷键

1. 点击 **♥ Tap to open**，或按 `Enter` / `Space`，开始约 23 秒的五幕序幕。读信时可以点击画面或按 `Space` 提前继续。按 `Esc` 或点击「跳过序幕」可直接进入主场景。
2. 等圣诞树和礼盒亮起，点击树上或雪地中的礼盒。拆封完成后，用 `←` / `→` 翻页，按 `Esc` 或点相框的关闭按钮返回。左下的「拆开回忆」也可以打开礼盒。
3. 将鼠标移到右下角的**星芒按钮**或点击它，展开控制台。可以直接选三套冬夜场景、调整树色和极光、隐藏代码区、控制音乐和切换全屏。
4. 在雪地里等雪狐、雪兔、驯鹿或月光麋鹿出现，看到悬停提示时点击可触发动作。拖动空白处可以微调视角，在画面上滚轮缩放。双击无交互物件的画面可以切换全屏。

### 主场景按键

| 按键 | 操作 |
| --- | --- |
| `Space` | 暂停或继续画面演出 |
| `R` / `Shift` + `R` | 重播圣诞树演出 / 回银河封面重看序幕 |
| `S` | 循环切换极夜雪谷、冰镜星海和雾凇冬林 |
| `T` / `1`–`5` | 轮换树色 / 直选树色 |
| `A` / `Shift` + `1`–`4` | 轮换极光 / 直选极光 |
| `P` | 切换树与极光的联动配色 |
| `F` / `B` | 放一朵烟花 / 放一批珠光气球 |
| `H` / `G` | 隐藏或恢复演出界面 / 隐藏或显示礼盒 |
| `Shift` + 鼠标划过 | 在夜空划出星尘 |
| `M` / `N` | 静音或恢复 / 有其他可播曲目时切到下一首 |
| `-` / `=`（也支持 `_` / `+`） | 每次降低或提高音量 5 个百分点 |
| `Esc` | 收起打开的相框。主场景里可退出浏览器全屏或关闭桌面窗口 |

### 音乐与留声机

树苏醒时，音乐从静音渐入。悬停留声机可查看曲名，左键点击切歌，右键点击暂停或继续音乐。右下音乐控台可以播放、暂停和拖动进度，点曲名可展开歌单，选择曲目及顺序、随机或单曲循环。拖动音量滑块、在音乐控台上滚轮操作，或点击喇叭静音。公开版只使用八音盒时，切歌需要先加入其他曲目。

<details>
<summary>彩蛋与收集进度</summary>

- 逐个拆开前六个礼盒，等每个相框的内容出现后再关闭，即可解锁庆典。解锁后可从左下角「重温彩蛋」再次播放。
- 树顶星星、夜空月亮和远处小屋各有互动。在主场景打字 `wish` 或 `love` 可以放出爱心烟花。
- 浏览器进度保存在该浏览器的本地站点存储中，桌面版进度保存在 `.runtime/keepsakes.ini`。

</details>

## 换照片和音乐

### 礼盒照片

把自己的 JPG、JPEG、PNG 或 WebP 放在 [`assets/photos/`](assets/photos/) 下。建议按 `01.jpg`、`02.jpg` 到 `08.jpg` 命名。刷新浏览器或重启桌面版后，程序按文件名自然排序读取前八张，依次放入三个树上礼盒和五个雪地礼盒。空位使用冬景卡片。相框中若有自己的照片，左右翻页会在已载入的照片间切换。目录没有照片时，可以翻看全部八张冬景卡片。

### 本地歌单

1. 把 MP3、M4A 放入 [`assets/music/`](assets/music/)，例如 `01 Artist - Winter Song.mp3`。默认按文件名自然排序，`歌手 - 歌名` 的格式方便自动显示曲目信息。
2. 需要指定顺序或标题时，在 `assets/music/` 新建 UTF-8 的 `manifest.json`。`file` 使用目录中的实际文件名，`track` 从 1 开始。缺少文件的曲位会标为「待补入」，播放时跳过。
3. 添加后刷新网页或重启桌面版。补入某条已有但缺失的曲目时，也可以重新打开歌单触发检查。如果桌面版无法解码 M4A，可使用 MP3，或把同名的 MP3 兼容副本放入 `assets/music/compat/`。

示例 `manifest.json`：

```json
[
  { "track": 1, "title": "Winter Song", "artist": "Artist", "file": "01 Artist - Winter Song.mp3" },
  { "track": 2, "title": "Snowfall", "artist": "Artist", "file": "02 Artist - Snowfall.m4a" }
]
```

第二首的兼容文件可命名为 `assets/music/compat/02 Artist - Snowfall.mp3`。个人照片、音乐和本地歌单均由 [`.gitignore`](.gitignore) 忽略，留在自己的工作副本。

### 改文案

| 想改的内容 | 文件和变量 |
| --- | --- |
| 封面标题、祝福卡与手写信 | [`src/prologue.js`](src/prologue.js) 中的 `INTRO_TITLE`、`INTRO_BLESSINGS`、`INTRO_LETTER_LINES` |
| 礼盒标题和配文 | [`src/memories.js`](src/memories.js) 中的 `GIFT_CAPTIONS` |
| 树下圣诞落款 | [`main.js`](main.js) 中的 `GREETING_LINE_1` 和 `GREETING_LINE_2` |
| 隐藏祝福语 | [`src/overlay.js`](src/overlay.js) 中的 `SECRET_SUBTITLE` |

保存后刷新网页或重启桌面版即可查看。

## 常见问题

| 遇到的问题 | 处理方式 |
| --- | --- |
| 提示找不到 `main.py` | 先完整解压 ZIP，用 `Get-ChildItem`（Windows）或 `ls`（macOS / Linux）确认当前目录看得到 `main.py`。有时解压会多套一层同名目录。 |
| `py` 找不到、`Unknown option: -3`，或 Python 在 `f"..."` 处报语法错误 | 用 `py -3.12 --version` 或 `python --version` 检查解释器。Windows 可运行 `winget install --id Python.Python.3.12 --exact`，安装后重新打开 PowerShell。若 `py` 仍指向旧版，直接使用新安装的 `python.exe` 完整路径。 |
| 桌面版自动打开浏览器，或安装在 300 秒后超时 | 自动安装未及时完成时，启动器会打开浏览器。关闭当前演出，在终端单独执行 `py -3.12 .\main.py --install-desktop`，等 `Desktop fullscreen runtime ready.` 后再启动。持续下载超时可先使用 `--serve-only` 运行浏览器版。 |
| `Address already in use` / `WinError 10048` | 停止还占用端口的旧演出，或把 `--port 8765` 改为 `--port 8766`，按终端打印的地址打开。 |
| 黑屏、提示 WebGL2 不可用或明显掉帧 | 更新浏览器与显卡驱动，确认浏览器已开启图形加速。也可打开 [低画质本机地址](http://127.0.0.1:8765/?quality=low)。 |
| 没有音乐 | 先点一次封面或画面，等树开始苏醒，再检查 `M` 静音状态和右下音量。自带八音盒会在没有可播音频时接管。M4A 播放失败时可用 MP3。 |

如果 `py` 指向旧版本，Windows 的用户级 Python 3.12 常见安装路径如下。自定义安装位置时，将 `$python312` 改成实际的路径。

```powershell
$python312 = "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
& $python312 --version
& $python312 .\main.py --serve-only --port 8765
```

### 下载慢时手动安装桌面依赖

桌面安装器对整个下载和安装过程设有 300 秒时限。如果网络较慢，可以在项目目录直接运行 pip，让依赖下载完成后再启动窗口。PowerShell 执行：

```powershell
py -3.12 -m venv .runtime
if ($LASTEXITCODE -ne 0) { throw 'Python 虚拟环境创建失败' }
& .\.runtime\Scripts\python.exe -m pip install --only-binary=:all: --timeout 90 --retries 4 PyQt6==6.10.0 PyQt6-Qt6==6.10.2 PyQt6-WebEngine==6.10.0 PyQt6-WebEngine-Qt6==6.10.2
if ($LASTEXITCODE -eq 0) { & .\.runtime\Scripts\python.exe .\main.py }
```

## 开发调试

在本机播放地址加 `?inspect=1`，例如 [打开调试模式](http://127.0.0.1:8765/?inspect=1)。可在浏览器开发者工具控制台用 `christmasShow.status()` 查看场景状态，或用 `christmasShow.seek(23)` 跳到主场景约第 23 秒。用 `quality=high`、`quality=medium` 或 `quality=low` 可固定画质，省略时使用自适应画质。

## 许可

项目原创代码与冬景卡片采用 [MIT 许可](LICENSE)。Three.js r180 保留其 [MIT 许可](vendor/three/LICENSE)。Great Vibes 字体保留 [SIL Open Font License 1.1](assets/GreatVibes-OFL.txt)。
