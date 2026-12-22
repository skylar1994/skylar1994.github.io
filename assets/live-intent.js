(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const form=el('aiIntentForm'); if(!form)return;
  const keys=['destination','duration','travelers','airport','child_seat','pace'];
  const labels={destination:['目的地','目的地'],duration:['旅行时长','旅行期間'],travelers:['出行人数','人数'],airport:['到达机场','到着空港'],child_seat:['儿童座椅','チャイルドシート'],pace:['出行节奏','旅行ペース']};
  const l=(zh,ja)=>document.documentElement.lang==='ja'?ja:zh;
  const state={configured:false,model:null,mode:'idle',original:'',fields:null,trace:null,confirmed:null,busy:false,feedback:'initial',error:''};
  const fields=el('aiFields'),textarea=el('aiIntent');
  // Dynamic text is localized explicitly, not fed back into the original translation engine.
  ['aiFields','aiFeedback','aiTrace','aiConnection','aiSource','aiLiveCount','aiLiveEvalStatus'].forEach(id=>el(id).setAttribute('data-no-localize',''));
  const savedInputs={};
  function setFeedback(){
    const messages={
      initial:['公开静态版不会自动调用模型；须启动随附服务并配置服务端密钥。','公開静的版ではモデルを自動呼び出ししません。同梱のサーバーを起動し、APIキーを設定してください。'],
      ready:['服务已配置。输入虚构旅行需求后，可发起真实模型请求。','サービス設定済み。架空の旅行要望を入力して実モデルへリクエストできます。'],
      running:['正在请求模型并校验输出…','モデルへのリクエストと出力検証中…'],
      live:['已收到 API 响应并通过结构校验。请对照上方原始需求核对所有字段，特别是否定或冲突。','APIの応答を受信し構造検証を通過。原文とすべての項目（特に否定・矛盾）を照合してください。'],
      manual:['手动填写模式：未调用模型。可留空表示待确认。','手動入力モード：モデル未呼び出し。不明項目は空欄のままで構いません。'],
      error:['模型请求未成功。已保留原始输入；可手动填写或重试。','モデルリクエスト失敗。入力を保持しました。手動入力または再試行できます。'],
      empty:['请输入 1–800 字的虚构旅行需求。','1〜800文字の架空の旅行要望を入力してください。'],
      confirmed:['需求已在当前页面确认。未创建订单，可导出记录。','現在のページで要望を確認済み。予約は作成していません。記録を出力できます。'],
      changed:['需求已改动，旧结果已清空。请重新调用模型或手动填写。','入力変更のため以前の結果をクリア。モデル再実行または手動入力してください。']
    };
    el('aiFeedback').textContent=l(...messages[state.feedback])+(state.error?' ('+state.error+')':'');
  }
  function render(){
    el('aiConnection').textContent=state.configured?l('服务已配置','サービス設定済み')+(state.model?' · '+state.model:''):l('未连接模型','モデル未接続');
    el('aiSource').textContent=state.mode==='live'?l('真实 API 返回 · 待复核','実API応答 · 要確認'):state.mode==='manual'?l('手动填写 · 非模型结果','手動入力 · モデル結果ではない'):l('等待输入','入力待ち');
    if(state.confirmed)el('aiSource').textContent=l('人工已确认 · 未预订','人による確認済み · 未予約');
    fields.replaceChildren();
    keys.forEach(k=>{
      const group=document.createElement('div');group.className='ai-field';
      const name=document.createElement('label');name.htmlFor='ai-'+k;name.textContent=l(...labels[k]);
      const input=document.createElement('input');input.id='ai-'+k;input.maxLength=120;input.type='text';
      input.disabled=state.busy||state.mode==='idle';
      input.placeholder=l('待确认','要確認');input.value=(savedInputs[k]??state.fields?.[k])||'';
      input.addEventListener('input',()=>{savedInputs[k]=input.value;state.confirmed=null;el('aiConfirm').disabled=false;el('aiExport').disabled=true;el('aiSource').textContent=state.mode==='live'?l('人工编辑 · 待复核','人による編集 · 要確認'):l('手动填写 · 待复核','手動入力 · 要確認');});
      group.append(name,input);fields.append(group);
    });
    el('aiTrace').textContent=state.trace?['Model: '+state.trace.model,'Request: '+state.trace.request_id,'Prompt: '+state.trace.prompt_version,state.trace.latency_ms+' ms'].join(' · '):'';
    el('aiConfirm').disabled=state.busy||state.mode==='idle';el('aiExport').disabled=!state.confirmed;
    form.querySelectorAll('button').forEach(b=>b.disabled=state.busy);textarea.disabled=state.busy;
    setFeedback();
  }
  function reset(mode='idle'){
    state.mode=mode;state.fields=null;state.trace=null;state.confirmed=null;state.error='';
    Object.keys(savedInputs).forEach(k=>delete savedInputs[k]);
  }
  textarea.addEventListener('input',()=>{if(state.mode!=='idle'){reset();state.feedback='changed';render();}});
  el('aiSample').addEventListener('click',()=>{textarea.value=l('两大一小去大阪5天，从关西机场到达，需要1个儿童座椅，不想太赶。','大人2人と子ども1人で大阪へ5日間。関西空港に到着、チャイルドシート1台希望、ゆっくり旅行したい。');reset();state.feedback=state.configured?'ready':'initial';render();});
  el('aiManual').addEventListener('click',()=>{if(!textarea.value.trim()){state.feedback='empty';render();return;}reset('manual');state.original=textarea.value.trim();state.feedback='manual';render();});
  form.addEventListener('submit',async e=>{
    e.preventDefault();const input=textarea.value.trim();
    if(!input||input.length>800){state.feedback='empty';render();return;}
    reset();state.original=input;
    if(!state.configured){state.mode='manual';state.feedback='error';state.error='not_configured';render();return;}
    state.feedback='running';state.busy=true;render();
    try {
      const r=await fetch('api/intent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:input}),signal:AbortSignal.timeout(42000)});
      const d=await r.json();
      if(!r.ok||d.mode!=='live_model'||!d.request_id||!d.fields)throw new Error(d.error||'invalid_response');
      if(!keys.every(k=>Object.hasOwn(d.fields,k)))throw new Error('invalid_response');
      state.mode='live';state.fields=d.fields;state.trace=d;state.feedback='live';
    }catch(err){state.mode='manual';state.feedback='error';state.error=String(err.message||'request_failed').slice(0,100);}
    finally{state.busy=false;render();}
  });
  el('aiConfirm').addEventListener('click',()=>{
    state.confirmed={mode:state.mode,source_text:state.original,model_response:state.trace,confirmed_fields:Object.fromEntries(keys.map(k=>[k,el('ai-'+k).value.trim()||null])),confirmed_at:new Date().toISOString(),booking_created:false};
    state.feedback='confirmed';render();
  });
  el('aiExport').addEventListener('click',()=>{
    if(!state.confirmed)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(state.confirmed,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='travel-intent-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  let liveEval=null;
  function evalDisplay(){
    if(liveEval?.kind!=='live_model_eval')return;
    const d=liveEval;el('aiLiveCount').textContent=d.total+' / 12';
    el('aiLiveEvalStatus').textContent=l('严格匹配 '+d.exact_pass+' 条 · 语义待复核 '+d.review_required+' 条 · 拦截或错误 '+d.blocked_or_error+' 条','厳密一致 '+d.exact_pass+'件 · 要レビュー '+d.review_required+'件 · ブロックまたはエラー '+d.blocked_or_error+'件');
    el('aiEvalDownload').hidden=false;
  }
  new MutationObserver(()=>{render();evalDisplay();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  render();
  if(location.protocol==='http:'||location.protocol==='https:'){
    fetch('api/status',{cache:'no-store'}).then(r=>r.ok&&r.headers.get('content-type')?.includes('application/json')?r.json():null).then(d=>{if(d?.configured){state.configured=true;state.model=d.model;if(state.feedback==='initial')state.feedback='ready';render();}}).catch(()=>{});
    fetch('assets/live-eval.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{liveEval=d;evalDisplay();}).catch(()=>{});
  }
})();
