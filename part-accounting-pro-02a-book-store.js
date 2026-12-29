  // Large books are immutable generations. Publish the small workspace head only
  // after IndexedDB commits, then compare that head on every subsequent save.
  let bookBase=null,bookPending=false,bookReady=Promise.resolve(),ledgerPage=0;
  const batchSizeGl=4000;
  const bundleUrl=global.document?.currentScript?.src;
  function bookOwner(){
    const user=global.getCloudSession?.()?.user;
    return JSON.stringify([getActiveWorkspaceId(),user?.id,user?.username,user?.role]);
  }
  function bookTransaction(mode,action){
    return new Promise((resolve,reject)=>{
      const req=global.indexedDB.open('AuditProBooks',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('snapshots');
      req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(Error('Đóng các tab cũ trước khi mở sổ.'));
      req.onsuccess=()=>{
        const db=req.result;
        try{
          const tx=db.transaction('snapshots',mode,{durability:'strict'});
          tx.onabort=()=>{db.close();reject(tx.error||Error('Giao dịch bị hủy.'));};
          const read=action(tx.objectStore('snapshots'));
          tx.oncomplete=()=>{db.close();resolve(read?.result);};
        }catch(e){db.close();reject(e);}
      };
    });
  }
  function bookHead(data,base){
    if(!base)return JSON.stringify(data);
    const {journalEntries:rows,...meta}=data;
    const offset=rows.length-base.lines.length;
    if(offset<0)throw Error('Không được cắt sổ lớn khi chưa sao lưu.');
    const edits=[];
    for(let i=0;i<base.lines.length;i++){
      const row=rows[i+offset];
      if(JSON.stringify(row)!==base.lines[i])edits.push([i,row]);
    }
    const body={ref:base.ref,meta,edits,added:rows.slice(0,offset)};
    return JSON.stringify({bookV2:body,seal:checksumString(JSON.stringify(body))});
  }
  async function readStoredBook(raw,ws){
    const head=JSON.parse(raw);
    if(!head?.bookV2)return {data:head,base:null};
    const {ref,meta,edits,added}=head.bookV2;
    if(head.seal!==checksumString(JSON.stringify(head.bookV2))||ref.ws!==ws||!ref.id.startsWith(ws+':'))
      throw Error('Chỉ mục sổ hỏng hoặc sai công ty.');
    const snapshot=await bookTransaction('readonly',store=>store.get(ref.id));
    if(!snapshot||snapshot.ws!==ws||checksumString(snapshot.json)!==ref.sum)throw Error('Thiếu bản sổ hoặc sai mã kiểm tra.');
    const rows=JSON.parse(snapshot.json).journalEntries;
    if(!Array.isArray(rows)||rows.length!==ref.count)throw Error('Sai số dòng.');
    const base={ref,lines:rows.map(row=>JSON.stringify(row))};
    for(const [index,row] of edits){
      if(!Number.isInteger(index)||index<0||index>=rows.length||!row)throw Error('Dòng sửa không hợp lệ.');
      rows[index]=row;
    }
    return {base,data:{...meta,journalEntries:added.concat(rows)}};
  }
  function openStoredBook(raw){
    const ws=getActiveWorkspaceId(),key=ledgerKey;
    const waiting=defaultState();
    waiting.recoveryNotice='Đang kiểm tra và mở sổ lớn…';
    waiting.bookWaiting=true;
    state=waiting;
    bookReady=readStoredBook(raw,ws).then(({base,data})=>{
      if(state!==waiting)return;
      if(ledgerKey!==key||!ledgerIsCurrent())throw Error('Sổ thay đổi trong lúc đọc.');
      bookBase=base;
      state=migrateState(Object.assign(defaultState(),data));
      render();
      global.DirectorReview?.schedule?.();
    }).catch(err=>{
      if(state!==waiting)return;
      waiting.bookFailed=true;
      waiting.recoveryNotice='Không mở được sổ. '+err.message+' Giữ nguyên dữ liệu và kiểm tra bản sao.';
      render();
    });
    return waiting;
  }
  function retireExpiredBooks(ws,expired){
    const ids=expired.map(b=>b.data?.bookV2?.ref?.id).filter(id=>typeof id==='string'&&id.startsWith(ws+':'));
    if(!ids.length)return;
    bookTransaction('readwrite',store=>{
      const ls=getStorage();
      const current=ls.getItem(storageKeyForWorkspace(ws));
      const backups=ls.getItem(autoBackupKeyForWorkspace(ws));
      if(!current||!backups)return;
      for(const id of ids)if(!current.includes(id)&&!backups.includes(id))store.delete(id);
    }).catch(e=>console.warn('Không dọn được phiên bản sổ cũ',e));
  }
  async function publishBook(next,reason,remote){
    if(bookPending||!ledgerIsCurrent()||state.recoveryNotice)return {ok:false,error:'Sổ đang thay đổi.'};
    const owner=bookOwner(),ws=remote?.ws||getActiveWorkspaceId(),key=storageKeyForWorkspace(ws);
    const active=ws===getActiveWorkspaceId(),initial=state;
    const prior=remote?remote.raw:ledgerSnapshot,old=remote?remote.local:state;
    const unchanged=()=>state===initial&&getStorage().getItem(key)===prior&&ledgerIsCurrent()&&owner===bookOwner();
    if(!unchanged())return {ok:false,error:'Sổ trên máy vừa thay đổi.'};
    bookPending=true;
    try{
      render();
      const now=new Date().toISOString();
      if(!remote){next.updatedAt=now;next.lastAutoBackupAt=now;}
      const json=JSON.stringify(next),id=ws+':'+uid('book');
      const ref={ws,id,sum:checksumString(json),count:next.journalEntries.length};
      const base={ref,lines:next.journalEntries.map(row=>JSON.stringify(row))};
      const head=bookHead(next,base);
      // A published generation is immutable. Reuse its sealed head as undo.
      const packed=prior&&!!JSON.parse(prior).bookV2;
      let undo=packed?prior:head;
      const previousJson=old&&!packed&&(prior||old.journalEntries.length||old.vouchers.length)?JSON.stringify(old):null;
      await bookTransaction('readwrite',store=>{
        store.add({ws,json},id);
        if(previousJson){
          const prev={ws,id:ws+':'+uid('undo'),sum:checksumString(previousJson),count:old.journalEntries.length};
          undo=bookHead(old,{ref:prev,lines:old.journalEntries.map(row=>JSON.stringify(row))});
          store.add({ws,json:previousJson},prev.id);
        }
      });
      function commit(){
        remote?.guard();
        if(!unchanged())throw Error('Phiên hoặc sổ đã đổi. Giữ nguyên bản hiện tại.');
        const ls=getStorage(),k=autoBackupKeyForWorkspace(ws);
        const previous=ls.getItem(k),list=JSON.parse(previous??'[]');
        if(!Array.isArray(list)||list.some(b=>!b?.data||checksumString(JSON.stringify(b.data))!==b.checksum||b.workspaceId&&b.workspaceId!==ws))
          throw Error('Kiểm tra kho sao lưu trước khi ghi.');
        const snap={at:now,workspaceId:ws,reason,checksum:checksumString(undo),data:JSON.parse(undo)};
        ls.setItem(k,JSON.stringify([snap,...list].slice(0,3)));
        try{ls.setItem(key,head);}
        catch(e){if(previous===null)ls.removeItem(k);else ls.setItem(k,previous);throw e;}
        if(active){bookBase=base;ledgerSnapshot=head;state=next;ledgerPage=0;}
        if(active)scheduleFindingScan();
        if(!remote)global.scheduleJournalSync?.();
        retireExpiredBooks(ws,list.slice(2));
      }
      if(global.navigator?.locks?.request)await global.navigator.locks.request('auditpro-book:'+key,commit);
      else commit();
      return {ok:true,head,accounts:next.accounts.length,journalEntries:next.journalEntries.length,vouchers:next.vouchers.length};
    }catch(e){return {ok:false,error:'Không thay sổ. '+e.message};}
    finally{bookPending=false;render();}
  }
  async function parseJournalFile(text){
    if(text.length<180000||!bundleUrl||!global.Worker)return parseBulkJournalCsv(text);
    const worker=new Worker(bundleUrl);
    try{
      return await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Hết thời gian đọc GL.')),120000);
        worker.onmessage=e=>{clearTimeout(timer);e.data.error?reject(Error(e.data.error)):resolve(e.data);};
        worker.onerror=()=>{clearTimeout(timer);reject(Error('Không khởi động được bộ đọc GL.'));};
        worker.postMessage(text);
      });
    }finally{worker.terminate();}
  }
  if(typeof DedicatedWorkerGlobalScope!=='undefined'&&global instanceof DedicatedWorkerGlobalScope){
    global.importScripts('./js-input-rules.js'+global.location.search);
    global.onmessage=e=>{
      try{global.postMessage(parseBulkJournalCsv(e.data));}
      catch(err){global.postMessage({error:err.message});}
    };
  }
