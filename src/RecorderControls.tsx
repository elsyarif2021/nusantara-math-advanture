import {useSyncExternalStore} from 'react';
import {ScreenRecorder,timeText,type RecorderState,type RecordingResult} from './screenRecorder.mjs';
import './screenRecorder.css';

type Snapshot={state:RecorderState;message:string;elapsed:number;result:RecordingResult|null};
const listeners=new Set<()=>void>();
const inactive:Snapshot={state:'idle',message:'',elapsed:0,result:null};
let snapshot=inactive;
let controller:ScreenRecorder|null=null;
let timer:number|undefined;
const isBusy=(state:RecorderState)=>['requesting','recording','paused','stopping'].includes(state);
function refresh(c:ScreenRecorder){
 snapshot={state:c.state,message:c.message,elapsed:c.totalMs(),result:c.result};
 for(const listener of listeners)listener();
 if(c.state==='ready'&&c.intentDownload&&c.result){
  c.intentDownload=false;
  const link=document.createElement('a');
  link.href=c.result.url;link.download=c.result.filename;
  document.body.append(link);link.click();link.remove();
 }
}
function getController(){
 if(!controller){
  controller=new ScreenRecorder({mediaDevices:navigator.mediaDevices,Recorder:window.MediaRecorder,urls:window.URL,notify:refresh});
  timer=window.setInterval(()=>controller?.tick(),500);
  window.addEventListener('beforeunload',e=>{
    if(controller&&isBusy(controller.state)){e.preventDefault();e.returnValue='';}
  });
  window.addEventListener('pagehide',e=>{
    if(!e.persisted){if(timer!==undefined)window.clearInterval(timer);controller?.dispose();}
  });
 }
 return controller;
}
function subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener)}}
function getSnapshot(){return snapshot}
export function RecorderControls({placement,activeOnly=false}:{placement:'header'|'map'|'quiz';activeOnly?:boolean}){
 const state=useSyncExternalStore(subscribe,getSnapshot,()=>inactive);
 const active=['recording','paused','stopping'].includes(state.state);
 const busy=isBusy(state.state);
 if(activeOnly&&!busy&&!state.result)return null;
 return <section className={'nma-recorder nma-recorder-'+placement} aria-label="Perekam layar" data-state={state.state}>
  <div className="nma-rec-controls">
   {!active&&!activeOnly&&<button type="button" className="nma-rec-button" disabled={busy} onClick={()=>{void getController().start()}}><span className="nma-rec-dot" aria-hidden="true">●</span> {state.state==='requesting'?'Menunggu izin…':'Rekam layar'}</button>}
   {state.state==='requesting'&&activeOnly&&<span>Menunggu izin rekam layar…</span>}
   {active&&<>
    <span className="nma-rec-clock" aria-label="Durasi rekaman">{timeText(state.elapsed)}</span>
    <button type="button" className="nma-rec-button" disabled={state.state==='stopping'} onClick={()=>getController().togglePause()}>{state.state==='paused'?'Lanjutkan':'Jeda'}</button>
    <button type="button" className="nma-rec-button nma-rec-stop" disabled={state.state==='stopping'} onClick={()=>getController().stop('',true)}>{state.state==='stopping'?'Menyimpan…':'Stop & unduh'}</button>
   </>}
   {state.result&&!busy&&<a className="nma-rec-button nma-rec-download" href={state.result.url} download={state.result.filename}>Unduh video</a>}
  </div>
  {state.message&&<p role="status" className="nma-rec-status">{state.message}</p>}
  {!state.message&&placement==='header'&&!activeOnly&&<small className="nma-rec-status">PC/laptop · Pilih tab permainan · Video disimpan di perangkat</small>}
 </section>
}
