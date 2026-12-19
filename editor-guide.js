'use strict';

window.Guide = {
  init() {
    const tips = {
      fresh: '新建地图。未保存的修改会提示确认。',
      openMap: '打开本机 .map 文件。',
      save: '下载增量存档。再次打开需要相同版本底图。',
      full: '下载包含底图的完整存档。打开时仍需要编辑器组件。',
      undo: '撤销最近一次编辑。',
      redo: '恢复刚撤销的编辑。',
      height: '填写选格海拔（米）。留空保持原值。',
      land: '选择格子的地貌分类。',
      cover: '选择格子的地表覆盖。',
      apply: '将填写的属性应用到当前选格。',
      reset: '恢复选格的采样属性，不清除水域或通行设置。',
      rule: '选择共边通行规则，再点地图共边或方向按钮。',
      layer: '切换地图显示方式，不会修改数据。',
      locate: '选择地名，地图将定位到附近。',
      shade: '显示或隐藏地形阴影。',
      labels: '显示或隐藏地名。',
      lines: '显示或隐藏格网。',
      contour: '设置等高线间距。',
      rivers: '控制原始水系的显示范围。',
      riparian: '标出原始河线穿过的格子，不会自动改变地形。',
      unit: '按每格公里数或指定行列数生成格网。',
      km: '设置每格的近似公里数。',
      cols: '设置格网列数。',
      rows: '设置格网行数。',
      region: '预览秦蜀范围，点击生成格网后生效。',
      hanzhong: '预览汉中范围和建议行列，点击生成格网后生效。',
      generate: '按预览范围和尺度生成新格网，替换当前地图。',
      plus: '放大地图。',
      minus: '缩小地图。',
      fit: '显示整个底图。',
      focusGrid: '缩放到当前格网范围。',
      help: '打开分组使用指南。'
    };
    const modes = {
      pan: '拖动浏览地图，点击格子查看信息。滚轮或双指缩放。',
      box: '拖出范围，再设置尺度并生成格网。',
      paint: '先设置属性，再拖动涂绘格子。',
      edge: '选中格子后设置相邻共边的双向通行规则。'
    };
    const style = document.createElement('style');
    style.textContent = `
      .guide-tip { position: fixed; z-index: 10002; max-width: min(300px, 90vw); padding: 7px 10px; border: 1px solid #b99d6d; border-radius: 5px; background: #102524; color: #fff4da; box-shadow: 0 3px 15px #0008; pointer-events: none; font: 13px/1.5 system-ui; }
      .guide-dialog { width: min(640px, 94vw); max-height: 85dvh; overflow: auto; background: #172e2c; color: #efe9d7; border: 1px solid #b99d6d; border-radius: 9px; padding: 18px; font: 14px/1.6 system-ui; }
      .guide-dialog::backdrop { background: #000a; }
      .guide-dialog h2 { margin: 0; color: #edce93; }
      .guide-dialog details { border-top: 1px solid #516661; padding: 10px 0; }
      .guide-dialog summary { cursor: pointer; color: #edce93; font-size: 15px; }
      .guide-dialog p { margin: 8px 0; }
      .guide-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
      @media (max-width: 600px) { .guide-dialog { max-height: 90dvh; padding: 14px; } }
    `;
    document.head.append(style);

    const tip = document.createElement('div');
    tip.className = 'guide-tip';
    tip.id = 'guide-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.append(tip);
    const descriptions = new WeakMap();
    let active;
    let keyboardFocus = false;

    function prepare(el) {
      if (!el || descriptions.has(el)) return;
      let value = tips[el.id] || modes[el.dataset.mode] || el.getAttribute('title');
      if (!value && el.closest('#edges')) value = '设置当前格与该方向邻格之间的双向通行规则。';
      if (!value) return;
      descriptions.set(el, value.replaceAll('；', '。'));
      el.removeAttribute('title');
    }
    function hide() {
      tip.hidden = true;
      if (active?.getAttribute('aria-describedby') === tip.id) active.removeAttribute('aria-describedby');
      active = null;
    }
    function show(el) {
      prepare(el);
      const value = descriptions.get(el);
      if (!value) return;
      hide();
      active = el;
      tip.textContent = value;
      tip.hidden = false;
      const r = el.getBoundingClientRect();
      const t = tip.getBoundingClientRect();
      tip.style.left = Math.max(5, Math.min(innerWidth - t.width - 5, r.left)) + 'px';
      tip.style.top = (r.bottom + t.height + 8 < innerHeight ? r.bottom + 5 : Math.max(5, r.top - t.height - 5)) + 'px';
      el.setAttribute('aria-describedby', tip.id);
    }
    document.querySelectorAll('button, select, input, #details').forEach(prepare);
    document.addEventListener('pointerdown', () => { keyboardFocus = false; hide(); }, true);
    document.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch') return;
      const el = e.target.closest('button, select, input, #details');
      if (el) show(el);
    });
    document.addEventListener('pointerout', e => {
      if (e.target.closest('button, select, input, #details') === active) hide();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') hide();
      else if (e.key === 'Tab') keyboardFocus = true;
    });
    document.addEventListener('focusin', e => {
      if (keyboardFocus && e.target.matches('button, select, input, #details')) show(e.target);
    });
    document.addEventListener('focusout', hide);
    document.addEventListener('click', hide, true);
    document.addEventListener('scroll', hide, true);

    const dialog = document.createElement('dialog');
    dialog.className = 'guide-dialog';
    dialog.setAttribute('aria-labelledby', 'guide-title');
    dialog.innerHTML = `
      <div class="guide-head"><h2 id="guide-title">地图编辑指南</h2><button type="button" aria-label="关闭使用指南">关闭</button></div>
      <details open><summary>快速开始：汉中</summary><p>在“建网”页签选择“汉中”预设，检查行列数，点击“生成格网”。放大后点选格子查看采样和属性，再按需要修改。完成后保存存档。</p></details>
      <details><summary>浏览与编辑模式</summary><p>浏览模式拖动平移，点击检查。框选模式拖出范围后生成格网。笔刷模式先选择属性再拖动涂绘。格边模式设置相邻格之间的通行。滚轮或双指可缩放，放大、缩小、全图和格网按钮可调整视野。</p></details>
      <details><summary>格子：查看与编辑</summary><p>浏览模式下按住 Ctrl（Mac 用 ⌘）逐格点击可多选，再次点击取消该格，普通点击恢复单选。可批量调整海拔、地貌、覆盖、恢复采样或修改陆行状态，整批可撤销。建筑操作需单选。在“格子”页签填写海拔或选择地貌、覆盖，点击“应用到选格”修改单格。地貌和覆盖下拉仅预览，点击应用或笔刷落笔才写入。应用后切换到游戏地形。“恢复采样”恢复该格属性，不清除水域或通行设置。撤销和重做可回退或恢复编辑。</p></details>
      <details><summary>图层与通行</summary><p>“图层”页签可切换综合游戏地形、坡度、平坦占比和通行建议图，也可控制阴影、地名、格网、等高线与水系显示。通行建议仅供参考，尚非正式规则。地貌和通行独立，采样结果受格网尺度影响。平坦占比统计格内坡度小于 5° 的采样点。浅青色显示贴近谷底且连续通往两侧的低缓区域。格边按钮上的易行、困难、险阻是基于原始高程的建议，选择自动可移除人工设置。</p></details>
      <details><summary>候选谷道</summary>
        <p>这是原始高程中的潜在通道，不代表已经有路。到「图层 → 通行建议」查看浅青色区域。</p>
        <ol>
          <li>格内高差至少 100 米，横纵各有至少 3 个采样点。</li>
          <li>只保留海拔不超过最低点加高差的 30%、坡度不超过 15° 的采样点。坡度先四舍五入到整数度。</li>
          <li>这些点要上下左右相连。至少一片连通区域须接触格子两条不同边的中间 60%，点数不少于格内较短一侧的采样点数。仅对角接触不算。</li>
        </ol>
        <p>例如最低 600 米、最高 1,600 米时，只检查海拔 900 米及以下的低缓区域。判定使用原始底图，调整格网会重新计算。</p>
        <p>共边按实际出口逐点比较。低缓区相接且跨边坡度不超过 15° 才计入，平地无需满足 100 米高差。连续宽度至少 500 米、最大高差不超过 45 米、最大坡度不超过 10° 的出口建议易行，其他有效出口建议困难，没有出口则建议险阻。宽度是采样估算，手动格边优先。</p>
      </details>
      <details><summary>古道核验</summary><p>载入秦川，在图层页选择陈仓道或褒斜道。只在参考节点连线两侧 15 公里内搜索，节点允许 10 公里误差。出口必须在同一片低缓地带上相接。全线要求一个连通区域经过全部节点，区段逐对检查。线段是检验标记，不代表道路真实走向。现代地形无法完整反映古代栈道、人工开凿和桥渡。</p></details>
      <details><summary>河道</summary><p>在“河道”页签编辑水域。原始水系是地理参考，游戏河道是另行生成的地图要素。保留真实河线，小河按可涉渡处理。五条大河可生成目标宽度为 1、2、3 格的水域。手绘水域或只擦水域可局部调宽，重新生成同名河会重置生成结果。转弯处和汇合处可能多占格。重复生成覆盖同名河道。若想专看生成结果，到图层页隐藏水系。拖动手绘或擦除水域，每笔可撤销。</p></details>
      <details><summary>地名示意</summary><p>在地名示意页输入文字，点添加后在地图上落点。拖动文字即可移动。选中文字或从列表定位后可改名、删除。标注跟随地图缩放和平移，独立于格子与城关，支持撤销和存档。祁山取祁山堡附近，街亭等古战场位置有争议，古道文字只提示所在区域。</p></details>
      <details><summary>添加、移动与删除城关</summary><p>在浏览模式点选空格，点击「＋城市」或「＋关隘」并输入名称。选格为城心，六个邻格为城墙，关隘只占一格。点选城关后点击「移动」，再点目标格，按 Esc 可取消。删除或移动会恢复已记录的城下水域。操作可撤销，保存地图后保留。</p></details>
      <details><summary>秦川与游戏渲染</summary><p>在建网页载入秦川，或打开 qinchuan-10km.map。城池以格心为中心绘制为 2 × 2 格。城心和六格城墙都不能驻留，攻城时可选射程内的城墙。关隘占一格。用格子页的城关列表定位，在分析视图对照参考点和落格位置。游戏渲染隐藏现代地名，蓝色水道占满整格，原始河线保留在地理视图。绿框可进，红框禁入。默认山地禁入，关隘可进，城市七格禁停。选格后点“可进入”即可开谷道，点“恢复自动”取消覆盖。水道需先擦除。格边和谷道核验独立于手动设置。编译战役地图时会读取城关和逐格通行设置。</p></details>
      <details><summary>建网与存档</summary><p>“建网”页签可选秦蜀、汉中或框选范围，按公里数或行列数生成格网。生成会替换当前地图，请先保存需要保留的工作。顶部“新建”和“打开”用于切换地图。“保存”下载增量存档，打开时需要相同版本底图。“完整导出”包含底图，打开时仍需编辑器组件。</p></details>
    `;
    document.body.append(dialog);
    const close = dialog.querySelector('button');
    let opener;
    close.onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => opener?.focus());
    document.getElementById('help')?.addEventListener('click', e => {
      opener = e.currentTarget;
      hide();
      dialog.showModal();
      close.focus();
    });
  }
};
