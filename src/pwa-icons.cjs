// Raster home-screen icons, using the orbital V geometry from vyrnivo-mark.svg.
// Dependency-free PNG generation at build time; no external service.
const zlib=require('node:zlib');
const fs=require('node:fs');
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(type,data){const name=Buffer.from(type),head=Buffer.alloc(8),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);name.copy(head,4);tail.writeUInt32BE(crc32(Buffer.concat([name,data])));return Buffer.concat([head,data,tail])}
function inside(x,y,p){let v=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)v=!v}return v}
function curve(p,a,b,c){const s=p[p.length-1];for(let i=1;i<=28;i++){let t=i/28,u=1-t;p.push([u*u*u*s[0]+3*u*u*t*a[0]+3*u*t*t*b[0]+t*t*t*c[0],u*u*u*s[1]+3*u*u*t*a[1]+3*u*t*t*b[1]+t*t*t*c[1]])}}
const v=[[28,34],[43,34],[64,80],[84,34],[101,34],[67,104],[58,104]];
const orbit=[[37,73]];
curve(orbit,[18,84],[21,92],[43,91]);curve(orbit,[63,90],[92,77],[104,66]);curve(orbit,[113,57],[111,52],[101,47]);curve(orbit,[117,51],[119,61],[106,73]);curve(orbit,[88,91],[54,104],[33,101]);curve(orbit,[12,98],[16,85],[37,73]);
function pixel(x,y){let rgb=[22,14,44];if(inside(x,y,v))rgb=[244,228,255];if(inside(x,y,orbit))rgb=[181,121,246];return rgb}
function icon(size){const data=Buffer.alloc((size*3+1)*size);for(let y=0;y<size;y++){for(let x=0;x<size;x++){let sum=[0,0,0];for(const dy of [.25,.75])for(const dx of [.25,.75]){const p=pixel(((x+dx)/size*128-64)/.8+64,((y+dy)/size*128-64)/.8+64);for(let i=0;i<3;i++)sum[i]+=p[i]}for(let i=0;i<3;i++)data[y*(size*3+1)+1+x*3+i]=Math.round(sum[i]/4)}}const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(data)),chunk('IEND',Buffer.alloc(0))])}
module.exports=function writeIcons(){for(const size of [180,192,512])fs.writeFileSync('dist/icon-'+size+'.png',icon(size));};
