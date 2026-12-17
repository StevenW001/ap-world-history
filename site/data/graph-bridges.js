/* ==========================================================================
   AP History · 跨单元「历史延续与因果」桥接边
   全图（graphs.all）原有 319 个节点、391 条记录都局限在单个单元内（含 1 条重复）。
   这里去重后补充 81 条跨单元的延续、因果、传播与冲突关系（合计 471 条），让 1200 年以来的
   全球史真正连成一张可以沿着时间漫游的网络。
   ========================================================================== */
(function () {
  "use strict";
  var D = (window.DATA && window.DATA.graphs) || {};
  var all = D.all;
  if (!all || !all.nodes || !all.edges) return;
  var ids = new Set(all.nodes.map(function (n) { return n.id; }));

  // [from, to, rel, note]
  var bridges = [
    // 1200 年前 → 后古典世界：同一制度、宗教与人群的延续
    ["u0-song-dynasty", "u1-song-dynasty", "continuity", "宋室南渡后，江南经济、科举社会与理学在 1200 年后继续展开。"],
    ["u0-islam", "u1-islam", "continuity", "伊斯兰教及其法律、贸易网络跨过 1200 年继续扩张。"],
    ["u1-islam", "u2-islam", "continuity", "伊斯兰教借商人、苏菲行者与帝国行政深入非洲与东南亚。"],
    ["u0-confucianism", "u1-neo-confucianism", "influence", "宋代儒学吸收佛道思想并回应社会变化，形成理学。"],
    ["u1-neo-confucianism", "u2-neo-confucianism", "continuity", "理学在元明时期成为科举与东亚社会的主流思想。"],
    ["u0-buddhism", "u1-khmer-empire", "influence", "佛教与印度教共同塑造吴哥王朝的王权与神庙。"],
    ["u0-silk-roads", "u2-silk-roads", "continuity", "陆上商路在蒙古和平时期重新畅通，商品、宗教与疾病随商队流动。"],
    ["u1-mongol-empire", "u2-mongol-empire", "continuity", "蒙古帝国分裂后，各汗国仍共享驿站、贸易与征服者遗产。"],
    ["u1-genghis-khan", "u2-genghis-khan", "continuity", "成吉思汗的征服与继承制度持续影响后蒙古时代的欧亚政治。"],
    ["u2-yuan-dynasty", "u1-mongol-empire", "part-of", "忽必烈建立的元朝是蒙古帝国在东亚的分支。"],
    ["u1-mansa-musa", "u2-mansa-musa", "continuity", "曼萨·穆萨的形象与西非黄金朝觐记忆在 1450 年后仍被传颂。"],
    ["u1-mali-empire", "u2-mali-empire", "continuity", "马里帝国的贸易与伊斯兰学术网络延续至 15 世纪。"],
    ["u1-ibn-battuta", "u2-ibn-battuta", "continuity", "伊本·白图泰的跨洲旅行记录了 14 世纪欧亚非世界的联系。"],
    ["u1-swahili-coast", "u2-swahili-city-states", "continuity", "斯瓦希里沿海城邦继续以黄金、象牙与印度洋商贸为生。"],
    ["u1-srivijaya-empire", "u2-malacca", "influence", "室利佛逝衰落后，马六甲承接了马六甲海峡的转口贸易。"],
    ["u1-champa-rice", "u2-champa-rice", "continuity", "来自占城的耐旱早熟稻继续推动水稻农业扩张。"],
    ["u1-black-death", "u2-black-death", "continuity", "黑死病多次复发，改变了欧亚与地中海的劳动力结构。"],
    ["u2-gunpowder-weapons", "u3-gunpowder-weapons", "continuity", "火药武器从宋元传入伊斯兰世界与欧洲，重塑了近代战争。"],
    ["u2-marco-polo", "u1-renaissance", "influence", "马可·波罗的东方见闻激发了欧洲对亚洲的好奇与人文主义想象。"],

    // 1450–1750：思想、贸易与帝国的连锁变化
    ["u0-byzantine-empire", "u3-conquest-of-constantinople", "cause", "拜占庭帝国的长期衰落让奥斯曼在 1453 年攻陷君士坦丁堡。"],
    ["u1-renaissance", "u3-protestant-reformation", "influence", "人文主义、古典研究与印刷网络为宗教改革提供了思想土壤。"],
    ["u1-renaissance", "u3-printing-press", "influence", "文艺复兴对古典文本的渴求推动了印刷术在欧洲的普及。"],
    ["u3-printing-press", "u5-enlightenment", "influence", "印刷业降低了知识成本，壮大了启蒙公众与沙龙文化。"],
    ["u3-protestant-reformation", "u5-enlightenment", "influence", "宗教改革引发的宽容与理性讨论推动了启蒙运动。"],
    ["u1-magna-carta", "u4-glorious-revolution", "influence", "《大宪章》的有限王权与议会传统成为英国宪政的重要资源。"],
    ["u1-english-parliament", "u4-glorious-revolution", "cause", "议会与斯图亚特王室的冲突最终引发光荣革命。"],
    ["u4-glorious-revolution", "u5-american-revolution", "influence", "光荣革命确立的议会主权与权利传统影响了北美殖民地。"],
    ["u3-louis-xiv", "u5-french-revolution", "cause", "路易十四的战争与凡尔赛宫廷开支加重财政危机，激化法国社会矛盾。"],
    ["u3-ottoman-empire", "u5-ottoman-empire", "continuity", "奥斯曼帝国在 18 世纪继续横跨欧亚非，并应对俄国与欧洲的挑战。"],
    ["u5-ottoman-empire", "u7-ottoman-empire", "continuity", "奥斯曼帝国延续到 20 世纪初，最终在一战后解体。"],
    ["u3-qing-dynasty", "u5-qing-china", "continuity", "清朝在 18 世纪达到鼎盛，同时面临人口、白银与对外贸易的新压力。"],
    ["u3-mughal-empire", "u4-mughal-empire", "continuity", "莫卧儿帝国在 17 世纪继续扩张与集权，成为南亚强大的伊斯兰帝国。"],
    ["u3-akbar", "u4-akbar-the-great", "continuity", "阿克巴的宗教宽容与行政改革遗产延续到 17 世纪的莫卧儿宫廷。"],
    ["u3-ottoman-empire", "u4-mughal-empire", "conflict", "奥斯曼与莫卧儿这两大伊斯兰火药帝国在西亚与南亚争夺影响力。"],
    ["u3-qing-dynasty", "u6-opium-war", "cause", "清朝的闭关贸易体制与鸦片走私冲突，最终引发鸦片战争。"],
    ["u4-transatlantic-slave-trade", "u5-haitian-revolution", "cause", "圣多明各的奴隶制度与种族压迫直接点燃了海地革命。"],
    ["u4-atlantic-system", "u5-industrial-revolution", "influence", "大西洋贸易与种植园资本为英国工业革命提供了资金、原料与市场。"],
    ["u4-mercantilism", "u5-capitalism", "influence", "重商主义的贸易保护与国家干预逐渐让位于自由市场资本主义。"],
    ["u4-casta-system", "u5-latin-american-independence", "cause", "殖民地种姓等级与克里奥尔人的不满推动了拉丁美洲独立运动。"],
    ["u4-british-east-india-company", "u6-indian-rebellion-1857", "cause", "东印度公司的殖民统治与军队改革引发 1857 年印度大起义。"],
    ["u4-dutch-east-india-company", "u6-dutch-east-indies", "influence", "荷属东印度公司破产后，荷兰政府直接接管并建立荷属东印度。"],
    ["u4-smallpox-epidemics", "u9-vaccines", "influence", "殖民扩张中的天花流行推动了人痘与牛痘接种技术的传播。"],

    // 1750–1900：革命、工业化与帝国主义
    ["u5-industrial-revolution", "u6-imperialism", "cause", "工业革命带来的原料需求、市场与军事优势推动新帝国主义扩张。"],
    ["u5-industrial-revolution", "u9-global-warming", "cause", "煤炭与石油驱动的工业化累积温室气体，成为全球变暖的主要根源。"],
    ["u5-industrial-revolution", "u6-global-migration", "cause", "工业化与交通革命带动了跨越大陆与海洋的大规模移民潮。"],
    ["u5-industrial-revolution", "u9-green-revolution", "influence", "工业化农业、化肥与机械技术为 20 世纪绿色革命奠定了基础。"],
    ["u5-nationalism", "u7-wwi", "cause", "民族主义与帝国主义竞争加剧欧洲列强对立，最终引爆一战。"],
    ["u5-nationalism", "u6-imperialism", "influence", "民族国家的竞争与民族优越论为帝国主义扩张提供动员话语。"],
    ["u5-communism", "u7-russian-revolution", "influence", "马克思与恩格斯的共产主义理论为俄国革命者提供了纲领。"],
    ["u5-meiji-restoration", "u6-meiji-japan", "cause", "明治维新开启日本的工业化、中央集权与对外扩张。"],
    ["u5-british-empire", "u6-british-empire", "continuity", "大英帝国进入帝国主义的巅峰时期，控制全球贸易与殖民地网络。"],
    ["u6-imperialism", "u7-wwi", "cause", "列强争夺殖民地与势力范围，加剧了导致一战的国际紧张。"],
    ["u6-indian-national-congress", "u7-gandhi", "influence", "印度国大党为甘地领导的反殖民群众运动提供了组织平台。"],
    ["u6-opium-war", "u7-chinese-revolution-1911", "cause", "鸦片战争后的列强侵略与民族危机推动了辛亥革命。"],

    // 1900 以后：战争、冷战、去殖民化与全球化
    ["u7-russian-revolution", "u8-soviet-union", "cause", "俄国革命与内战最终催生了苏联。"],
    ["u7-wwii", "u8-cold-war", "cause", "第二次世界大战的战时同盟在战后迅速分裂为美苏冷战。"],
    ["u7-cold-war", "u8-cold-war", "continuity", "冷战从欧洲扩展到亚洲、非洲与拉丁美洲，持续塑造战后秩序。"],
    ["u7-decolonization", "u8-partition-of-india", "cause", "二战后英国无力维持殖民统治，非殖民化浪潮促成印巴分治。"],
    ["u7-gandhi", "u8-gandhi", "continuity", "甘地的非暴力不合作思想在战后印度独立与民权运动中继续回响。"],
    ["u7-balfour-declaration", "u8-israel", "cause", "《贝尔福宣言》对犹太人建国的支持为以色列的建立埋下伏笔。"],
    ["u7-holocaust", "u9-universal-declaration-human-rights", "cause", "纳粹大屠杀的惨痛教训推动了战后国际人权法的形成。"],
    ["u7-united-nations", "u9-universal-declaration-human-rights", "influence", "联合国成为《世界人权宣言》与国际人权体系的平台。"],
    ["u7-united-nations", "u9-united-nations", "continuity", "联合国从战后安全组织发展为涵盖发展、卫生与维和的全球机构。"],
    ["u8-cold-war", "u9-space-exploration", "cause", "美苏太空竞赛将火箭与卫星技术推向新高度。"],
    ["u8-soviet-union", "u9-space-exploration", "cause", "苏联的航天计划率先将人造卫星与人类送入太空。"],
    ["u7-cold-war", "u9-internet", "cause", "冷战时期的军事通信与科研网络孕育了互联网。"],
    ["u8-cold-war", "u9-world-trade-organization", "influence", "冷战结束与全球化加速推动世界贸易组织的成立。"],
    ["u8-civil-rights-movement", "u9-civil-rights-act", "cause", "美国民权运动的政治压力推动 1964 年《民权法案》通过。"],
    ["u8-apartheid", "u9-mandela", "cause", "南非的种族隔离制度催生了曼德拉领导的反种族隔离运动。"],
    ["u8-mandela", "u9-mandela", "continuity", "曼德拉从囚徒到总统的遗产延续到 21 世纪的南非民主政治。"],
    ["u7-decolonization", "u8-ghana", "influence", "撒哈拉以南非洲的去殖民化浪潮推动加纳于 1957 年独立。"],
    ["u8-british-empire", "u9-brexit", "influence", "大英帝国的历史遗产与疑欧传统影响了英国脱欧公投。"],
    ["u9-global-warming", "u9-paris-agreement", "cause", "全球变暖加剧推动各国签订《巴黎协定》以合作减排。"],
    ["u9-internet", "u9-social-media", "cause", "互联网普及为社交媒体平台的兴起提供了基础设施。"],
    ["u8-cold-war", "u9-reagan", "influence", "冷战后期里根的军备与对苏政策加速了苏联阵营的变化。"],
    ["u6-meiji-japan", "u7-wwii", "influence", "明治维新以来的工业化与扩张主义最终把日本推向二战。"],
    ["u6-imperialism", "u8-apartheid", "influence", "帝国主义的种族等级观念影响了南非种族隔离制度的形成。"],
    ["u0-fertile-crescent", "u1-islam", "influence", "伊斯兰教兴起于新月沃地南缘的阿拉伯半岛，并继承了两河流域与黎凡特的文明遗产。"],
    ["u0-ancient-egypt", "u3-ottoman-empire", "influence", "1517 年奥斯曼帝国征服马穆鲁克埃及，古代埃及的遗产被纳入伊斯兰帝国。"],
    ["u1-incan-empire", "u4-spanish-empire", "conflict", "西班牙征服者击败印加帝国，将其纳入新西班牙与秘鲁殖民地体系。"],
    ["u1-mexica-empire", "u4-spanish-empire", "conflict", "科尔特斯率西班牙军队攻陷特诺奇蒂特兰，墨西加帝国灭亡。"],
    ["u3-tokugawa-shogunate", "u5-meiji-restoration", "cause", "德川幕府的锁国与统治危机最终被明治维新推翻。"],
    ["u4-russian-empire", "u5-russian-empire", "continuity", "俄罗斯帝国在 19 世纪继续扩张，并面临工业化与革命的挑战。"],
  ];

  var added = [];
  // 清掉原始数据中的一条重复边（u5-muhammad-ali → u5-ottoman-empire），
  // 保持「一条关系只记录一次」，也让全图计数稳定。
  var seenEdge = new Set();
  all.edges = all.edges.filter(function (e) {
    var k = e.from + "→" + e.to;
    if (seenEdge.has(k)) return false;
    seenEdge.add(k);
    return true;
  });
  var existing = new Set(all.edges.map(function (e) { return e.from + "→" + e.to; }));
  bridges.forEach(function (b) {
    var key = b[0] + "→" + b[1];
    if (!ids.has(b[0]) || !ids.has(b[1])) return;
    if (existing.has(key)) return;
    existing.add(key);
    added.push({ from: b[0], to: b[1], rel: b[2], note: b[3], bridge: true });
  });
  all.edges.push.apply(all.edges, added);
  window.DATA.graphBridges = { count: added.length, edges: added };
})();
