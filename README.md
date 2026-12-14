# 莆田萌萌麻将 · 手机版 App 云端一键出 APK 指南

本压缩包已内置 **GitHub 云端自动打包脚本**（`.github/workflows/build-apk.yml`），电脑无需安装 Android Studio，几分钟即可免费生成可安装在安卓手机上的 `.apk` 安装包。

---

## 方法一：GitHub 云端免费自动生成 APK（最推荐）

### 第 1 步：创建免费 GitHub 仓库
1. 打开 [https://github.com](https://github.com) 登录（没有账号可免费注册）。
2. 点击右上角 **+** → **New repository**，仓库名填 `putian-mahjong`，勾选 Public 或 Private 均可，点击 **Create repository**。

### 第 2 步：上传压缩包里的所有文件
1. 解压本压缩包。
2. 在新建的仓库页面点击 **uploading an existing file**（或用 Git 推送）。
3. **注意：** 一定要把隐藏文件夹 `.github`（里面的 `workflows/build-apk.yml`）以及 `www`、`package.json`、`capacitor.config.json`、`server.js` 一起传上去。
   - 如果网页拖拽看不到 `.github` 文件夹，可以在电脑终端里进入解压目录运行：
     ```bash
     git init
     git add .
     git commit -m "init putian mahjong"
     git branch -M main
     git remote add origin https://github.com/你的用户名/putian-mahjong.git
     git push -u origin main
     ```
   - 或者在 GitHub 网页点 **Add file → Create new file**，路径填 `.github/workflows/build-apk.yml`，把本包里同名文件内容粘贴进去并提交。

### 第 3 步：下载自动打包好的 APK
1. 上传后点击仓库顶部的 **Actions** 标签页，会看到 **Build Putian Mahjong Android APK** 正在运行（约 2～4 分钟变成绿色对勾 ✅；也可以点进去手动点 **Run workflow** 触发）。
2. 点进这次成功的记录，滑到最下方 **Artifacts** 区域，点击 **`Putian-Cute-Mahjong-APK`** 下载。
3. 解压下载的文件，把里面的 **`app-debug.apk`** 发到安卓手机上点击安装即可（首次安装按提示允许「安装未知来源应用」）。

---

## 方法二：免打包直接装到手机桌面（iPhone / 安卓通用）
1. 将本目录部署到 Render / Railway / Fly.io 或自有服务器（`npm install && npm start`）。
2. 用手机浏览器打开网址：
   - **iPhone (Safari)**：点底部「分享」→ **「添加到主屏幕」**。
   - **安卓 (Chrome/Edge)**：点右上角菜单 → **「安装应用」 / 「添加到主屏幕」**。

## 方法三：电脑本地打包（已装 Android Studio）
```bash
npm install
npx cap add android
npx cap sync android
npx cap open android
```
在 Android Studio 中点击 **Build → Build Bundle(s) / APK(s) → Build APK(s)** 即可。
