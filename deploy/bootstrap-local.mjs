// Run only on the dedicated local storage network with bucket-scoped bootstrap credentials.
import {S3} from './service/s3.mjs';
const s3=new S3({endpoint:'http://seaweedfs:8333',bucket:'hcc-nextstorage-local',accessKey:process.env.BOOT_KEY,secretKey:process.env.BOOT_SECRET,
  fetcher:async(...args)=>{
    const response=await fetch(...args);
    if(response.status===409 && (await response.clone().text()).includes('<Code>BucketAlreadyOwnedByYou</Code>')){
      await response.body?.cancel();return new Response(null,{status:200});
    }
    return response;
  }});
for(let attempt=0;;attempt++){
  try{await s3.request('PUT','');break;}
  catch(error){if(attempt===29)throw error;await new Promise(resolve=>setTimeout(resolve,2000));}
}
console.log('Dedicated bucket ready; existing contents preserved.');
