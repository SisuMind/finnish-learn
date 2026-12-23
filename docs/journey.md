# Suomen matka · 芬兰之旅

让用户学会一门语言，同时慢慢认识一个国家。每个学习日都向前走一点，旅行护照记录的是自己走过的日子。

## 产品约定

星星反馈一轮表现，等级代表累计投入，勋章记录具体成果，课程跟踪学习进度，旅行承载时间、文化与回忆。旅行不要求连续打卡，不绑定 CEFR，不收费，不用星星买车票。每天完成练习、复习、游戏或读完新文章至多前进一步。文化内容自愿探索，听欢迎词、答文化题、保存明信片不刷进度。

## P0 · 兼容与路线

保留原六站的抵达日与第 100 天极光主题。按去重的本地学习日期重新推算，未记录的启程日期不补造。旧档导入和多设备合并不连续弹出历史抵达动画。系列勋章保留原有阶段标识。个人页独立风景卡突出当前城市、下一站和剩余学习日。路线为主题串联，不代表实际列车线路。

| 篇章 | 目的地与累计学习日 |
|---|---|
| 南部初遇 | Helsinki 0 · Porvoo 3 · Espoo 5 · Vantaa 7 · Tampere 10 · Hämeenlinna 14 |
| 湖泊与森林 | Lahti 18 · Jyväskylä 22 · Kuopio 26 · Oulu 30 · Mikkeli 37 · Savonlinna 45 |
| 北极光之路 | Kemi 52 · Rovaniemi 60 · Sodankylä 70 · Saariselkä 80 · Ivalo 90 · Inari 100 |
| 波罗的海之风 | Turku 115 · Naantali 130 · Rauma 145 · Pori 160 · Vaasa 180 · Mariehamn 200 |
| 东部秘境 | Lappeenranta 225 · Imatra 250 · Joensuu 275 · Koli 300 · Nurmes 330 · Kajaani 365 |
| 北境远征 | Kuusamo 410 · Ruka 460 · Levi 520 · Ylläs 580 · Kilpisjärvi 650 · Utsjoki 730 |

## P1 · 视觉与探索

北欧旅行手账风格。先做按章探索的离线路线、印章护照、当前站与可重访目的地。印章采用油墨质感，与金属勋章区分。首六站优先定制地标。长期目标包括可缩放拖动的芬兰地理地图、列车沿路线前进、独立全屏页面和无障碍列表。长途段每隔一两周可加入自然发现或休息站，后续扩展群岛、国家公园、建筑路线。

## P2 · 文化学习

先完成首章。每站提供地标插画、芬兰语欢迎词、原创短文、3–5 句实用表达、5–8 个词、2–3 道趣味题，中英释义和芬兰语发音。内容难度可递增，不能成为旅行门槛。发布前核实文化事实、地名变格和译文，保留来源。未编辑的城市不放占位课文。

## P3 · 回忆与分享

抵达反馈融入本轮结果。规划可跳过的 2.5–3 秒列车出发、风景展开与盖章动画，遵守减少动态效果和声音偏好。按芬兰月份切换季节装饰。离线导出横版 3:2 和竖版 3:4 明信片，包含城市、日期、地标和邮戳。后续制作六站回忆海报、365 与 730 学习日纪念册。篇章奖励候选依次为南部纪念章、湖泊分享背景、极光主题、海岸主题、秋日森林主题、北境纪念章与头像框。

## 验收

逐站验证前一日、抵达当天、重复学习、跨年和中断。旧六站日期、100 天主题、最高天数和历史勋章不丢失。验证重访不改进度、未到站不可领章、双语与键盘、窄屏、离线导出、读屏标签和减少动效。将未实现的设计与实际发布范围明确分开。

## 当前实现

- 数据由 `app/progress.js` 根据现有学习日推导。旅程不创建额外进度档案。第一站从启程开始，学习日与实际日历年相互独立。36 张站点图用本地 SVG 绘制，风景、邮戳、结算卡、海报与纪念册共用同一份画面。
- 路线图允许拖动、双指或滚轮缩放、键盘方向键及加减号操作，放大范围为 1–8 倍，按钮可复位。列车按两站之间的学习日比例移动。地点和线路为示意，仅作学习引导。
- 抵达时在现有奖励界面展开风景、驶入列车、落下邮戳。音效沿用设置，减少动效时静态展示。旧档回放及重访不触发盖章仪式。
- 每站含一篇原创片段、三句表达、五个词、一题阅读理解和两题词义题。支持中英释义与芬兰语朗读。旅程内容在本地，朗读沿用设备语音，取决于浏览器和已安装的语音包。
- 进入「我的 → 芬兰之旅 → 篇章奖励与纪念册」可查看已获权益。每章完成后可导出 1440×1920 六站海报，单站保留 1440×960 及 1080×1440 两种 PNG。
- 纪念册以本地学习日期为准，分别截止到第 365 和第 730 个学习日，收录前 30 站和全部 36 站。导出无脚本 HTML，内嵌插画与双语故事，可离线打开或用浏览器打印。文件含抵达日期，不含账号、错题、测验或备份数据。导入更早记录可能改变重新导出时的日期。

| 学习日 | 解锁 | 使用方法 |
|---|---|---|
| 14 | 南部旅行纪念章 | 在篇章奖励中展示 |
| 45 | 湖泊分享背景 | 旅程及成就分享卡可选，与极光背景互斥 |
| 100 | 极光主题 | 继续沿用旧主题开关 |
| 200 | 海岸主题 | 可在篇章奖励或设置中启用 |
| 365 | 秋日森林主题、首本纪念册 | 主题可选，纪念册单独导出 |
| 730 | 北境探险家纪念章、头像框、第二本纪念册 | 可切换头像框并保留原有头像 |

### 维护与验证

站点增改需同步检查 `app/progress.js` 中的站序、地名变格与门槛，`app/journey.js` 中的坐标、插画、故事和阅读题，以及中英标签和本页资料来源。运行 `node scripts/test-flow.mjs`、`node scripts/test-mobile.mjs --release` 和浏览器中的 `tests/browser-flow.html`。重点复查跨篇章列车、移动触控、重访、主题资格、海报和纪念册导出。

### 首章取材

场景依据下列机构介绍，人物、动作和对话为原创练习。

- [赫尔辛基市集广场与渡轮](https://www.myhelsinki.fi/visit/helsinkis-islands-ferries-and-routes/)
- [波尔沃河岸仓房](https://www.visitporvoo.fi/en/activities-and-experiences/top-5-places-to-take-the-perfect-holiday-picture-in-porvoo/)
- [努克西奥国家公园](https://www.luontoon.fi/en/destinations/nuuksio-national-park)
- [赫尔辛基机场交通](https://www.finavia.fi/en/airports/helsinki-airport/access)
- [坦佩雷公共桑拿](https://visittampere.fi/en/articles/the-hottest-public-saunas-in-tampere/)
- [海梅城堡](https://www.kansallismuseo.fi/en/haemeenlinna/yhteystiedot-2)

### 第二至六章取材

以下链接按路线顺序对应各站的场景，练习文字为原创。故事中的第一人称经历属于虚构，不提供实时开放或交通信息。

- 湖泊与森林　[Lahti](https://www.hiihtomuseo.fi/en/do-and-discover/services-of-lahti-sports-centre/) · [Jyväskylä](https://visitjyvaskyla.fi/en/tour/the-aalto-route/) · [Kuopio](https://www.kuopio.fi/en/destinations/puijo-observation-tower/) · [Oulu](https://visitoulu.fi/en/product/pyoraillen-oulussa/) · [Mikkeli](https://www.visitmikkeli.fi/en/palvelut/mikkeli-market-square) · [Savonlinna](https://www.visitsaimaa.fi/all-destinations/olavinlinna)
- 北极光之路　[Kemi](https://www.icebreaking.com/icebreaker-sampo-cruise/) · [Rovaniemi](https://santaclausvillage.info/) · [Sodankylä](https://msfilmfestival.fi/en/history/) · [Saariselkä](https://www.saariselkamajoitus.fi/en/tobogganing/) · [Ivalo](https://laplandnorth.fi/en/destinations/ivalo/?navref=paragraph) · [Inari](https://www.museot.fi/en/museums/saamelaismuseo-siida)
- 波罗的海之风　[Turku](https://en.visitturku.fi/the-aura-riverside-explore-local) · [Naantali](https://www.naantali.fi/en/nr-7-naantalis-old-port) · [Rauma](https://whc.unesco.org/en/list/582/) · [Pori](https://www.visitpori.fi/en/yyteri/yyteri/) · [Vaasa](https://www.vaasa.fi/en/see-and-experience/the-kvarken-archipelago-world-heritage-site/experience-kvarken/to-see-in-the-kvarken/the-gems-of-the-archipelago/) · [Mariehamn](https://www.pommern.ax/en/plan-your-visit/)
- 东部秘境　[Lappeenranta](https://www.visitlappeenranta.fi/en/Experience/Sandcastle) · [Imatra](https://kansallisihme.fi/en/imatrankoski-rapids) · [Joensuu](https://www.joensuu.fi/en/latest/articles/light-and-wood-by-the-river/) · [Koli](https://www.visitkarelia.fi/en/koli-iconic-landscape) · [Nurmes](https://visitbomba.fi/en/all-places/bomba-house/) · [Kajaani](https://www.visitkajaani.fi/en/palvelu/Kajaani-Castle-Ruins/)
- 北境远征　[Kuusamo](https://www.luontoon.fi/sv/artiklar/oulangan-historia) · [Ruka](https://www.ruka.fi/en/rinteet) · [Levi](https://www.levi.fi/en/ski/levi-ski-resort-services/scenic-lifts/) · [Ylläs](https://map.yllas.fi/) · [Kilpisjärvi](https://www.luontoon.fi/fi/kohteet/saana-ja-kilpisjarvi/ohjeet-ja-saannot) · [Utsjoki](https://exploreutsjoki.fi/en/see-and-experience-utsjoki/sami-saldi-the-sami-bridge/)
