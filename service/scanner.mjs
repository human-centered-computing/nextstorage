import { createConnection } from 'node:net';
// ClamAV clamd INSTREAM on a restricted internal network. No scanner = no delivery.
export function clamScanner({host,port=3310}={}){
  if(!host)return async()=> 'unavailable';
  return bytes=>new Promise(resolve=>{
    const socket=createConnection({host,port});let response='',done=false;
    const finish=result=>{if(done)return;done=true;socket.destroy();resolve(result);};
    socket.setTimeout(15000);
    socket.on('timeout',()=>finish('unavailable'));
    socket.on('error',()=>finish('unavailable'));
    socket.on('end',()=>finish('unavailable'));
    socket.on('data',chunk=>{
      response+=chunk.toString('utf8');
      if(response.length>4096)return finish('unavailable');
      if(response.includes('\0')||response.includes('\n')){
        if(/^stream: OK[\0\n]$/.test(response))finish('clean');
        else if(/^stream: .+ FOUND[\0\n]$/.test(response))finish('infected');
        else finish('unavailable');
      }
    });
    socket.on('connect',()=>{
      socket.write('zINSTREAM\0');
      for(let offset=0;offset<bytes.length;offset+=65536){
        const chunk=bytes.subarray(offset,offset+65536),length=Buffer.alloc(4);length.writeUInt32BE(chunk.length);
        socket.write(length);socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}
