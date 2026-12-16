<div align="center">

# 量序自动监测上号小程序

量序缺口监测与自动上号Chrome插件

检测间隔可选 · 缺口开放手机大声提醒 · 多账号排队自动入池

[中文](README.md) | [English](README.en.md)

</div>

---

## 项目介绍

量序的缺口开放时间很短，靠人工刷页面很难抢到，第三方监控页又经常出现断报和滞后。本插件直接调用量序官方接口按设定间隔监测缺口，开放后第一时间通过Bark推送到手机，并可自动将排队账号逐个提交入池，省去守在电脑前的麻烦。

## 界面预览

<div align="center">
<img src="assets/preview.svg" width="420" alt="插件界面预览">
</div>

状态条变绿表示缺口开放，队列和日志一目了然。

<div align="center">
<img src="assets/status-open.svg" width="560" alt="缺口开放状态条变绿">
</div>

缺口已满时状态条变红，插件继续等待，不用守着看。

<div align="center">
<img src="assets/status-full.svg" width="560" alt="缺口已满状态条变红">
</div>

站点打勾、Bark提醒开关、检测间隔都在设置区，一眼能看懂。

<div align="center">
<img src="assets/settings.svg" width="520" alt="站点选择与检测间隔设置">
</div>

## 功能特性

- **实时监测**：按设定间隔直连量序官方接口，不依赖第三方监控页
- **手机提醒**：缺口开放时通过Bark发送重要警告，静音状态下也能响铃
- **语音提醒**：缺口开放时电脑语音播报现在可以上号了
- **自动上号**：多账号排队提交，一次上一个，平台提示上号完成就自动上下一个，不等入池结果；你给多少上多少，缺口满了自动停，没上的留在队列等下次开放，上过的绝不上第二遍
- **Token自动续期**：登录一次即可全天使用，过期前自动换新
- **防重复提交**：提交失败或结果不明时立即暂停，不自动重试
- **站点可选**：氢、锂等站点打勾选择，只监测想上的站，不勾表示全部
- **提醒可选**：Bark手机提醒可开可关，关掉只用桌面通知
- **间隔可选**：检测间隔可选3秒、5秒、10秒、15秒、30秒、1分钟
- **灵活设置**：可设置缺口门槛，重复邮箱自动去重
- **运行日志**：记录每次提交与入池结果，邮箱自动打码
- **历史记录**：缺口开放记录与上号成功记录，几点开的、缺多少、哪个号几点入池成功都能看
- **异常退避**：网络异常自动指数退避重试，连续失败5次手机提醒
- **防重复提交**：提交前落盘记录，后台重启也不会重复提交同一账号
- **监测不中断**：自动提交在后台进行，不阻塞缺口监测

## 功能图解

<div align="center">
<img src="assets/feature-alert.svg" width="560" alt="Bark手机提醒">
</div>

<div align="center">
<img src="assets/feature-queue.svg" width="560" alt="多账号排队自动上号">
</div>

<div align="center">
<img src="assets/feature-token.svg" width="560" alt="Token自动续期">
</div>

<div align="center">
<img src="assets/feature-history.svg" width="560" alt="缺口记录">
</div>

<div align="center">
<img src="assets/feature-privacy.svg" width="560" alt="数据只存本地">
</div>

## 隐私说明

所有数据仅保存在本地。账号队列、Token和密码只存在于本次Chrome会话，关闭浏览器自动清除；防重复提交只保存邮箱的哈希值，不保存完整邮箱，入池失败会自动解除去重可重新提交。插件仅连接量序官方接口与Bark推送服务，无作者服务器，不收集任何用户数据。代码完全开源，欢迎审计。

## 快速开始

1. 下载本仓库并解压到固定文件夹
2. Chrome打开`chrome://extensions/`，开启右上角开发者模式
3. 点击加载已解压的扩展程序，选择解压后的文件夹
4. 在Chrome中登录量序工作台

## 使用方法

**仅监测提醒**：填写Bark的Key，点击测试提醒确认手机响铃，再点击开始监测。

**自动上号**：填写量序用户名和密码，点击登录并获取Token；账号队列一行一个JSON粘贴保存，勾选自动提交后开始监测。

```json
{"email":"a@gmail.com","refresh_token":"..."}
{"email":"b@gmail.com","refresh_token":"..."}
```

## 注意事项

- 监测期间需保持电脑与Chrome开启
- 建议先开启仅监测模式验证准确性，再用单个账号测试自动提交
- 请遵守量序平台规则，账号风险自担

## 开源许可

本项目采用MIT许可，欢迎Fork与贡献。
