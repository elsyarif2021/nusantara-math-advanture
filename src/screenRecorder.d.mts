export type RecorderState='idle'|'requesting'|'recording'|'paused'|'stopping'|'ready'|'error';
export type RecordingResult={url:string;filename:string;size:number;type:string};
export class ScreenRecorder {
  constructor(options?:{mediaDevices?:MediaDevices;Recorder?:typeof MediaRecorder;urls?:typeof URL;now?:()=>number;notify?:(c:ScreenRecorder)=>void;maxBytes?:number;maxMs?:number});
  state:RecorderState;
  message:string;
  result:RecordingResult|null;
  intentDownload:boolean;
  supported():boolean;
  totalMs():number;
  start():Promise<boolean>;
  togglePause():void;
  tick():void;
  stop(reason?:string,download?:boolean):void;
  dispose():void;
}
export function timeText(ms:number):string;
export function filenameFor(type:string,date?:Date):string;
export function chooseMime(recorder:typeof MediaRecorder):string;
