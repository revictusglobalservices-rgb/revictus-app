// Le portrait est fourni par le profil autorisé ; aucune image personnelle dans les sources publiques.
export default function TeamAvatar({nom,photo,online,size=34}:{nom:string;photo?:string|null;online?:boolean;size?:number}){
 const image=typeof photo==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(photo)&&photo.length<=200000?photo:null;
 const initials=nom.trim().split(/\s+/).filter(Boolean).map(x=>x.charAt(0).toUpperCase()).slice(0,2).join("")||"?";
 return <span style={{width:size,height:size,display:"inline-block",position:"relative",flexShrink:0,verticalAlign:"middle"}} aria-label={online===undefined?undefined:online?"Online":"Offline"} role={online===undefined?undefined:"img"}>
 <span style={{width:"100%",height:"100%",borderRadius:"50%",overflow:"hidden",background:"#607890",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:Math.round(size*.36),fontWeight:700,lineHeight:1}}>{image?<img src={image} alt="" style={{display:"block",width:"100%",height:"100%",objectFit:"cover",borderRadius:"50%"}}/>:<span aria-hidden="true">{initials}</span>}</span>
 {online!==undefined&&<span aria-hidden="true" style={{position:"absolute",width:Math.max(10,Math.round(size*.30)),height:Math.max(10,Math.round(size*.30)),right:-1,bottom:-1,border:"2px solid white",borderRadius:"50%",background:online?"#24863b":"#e98521"}}/>}
 </span>;
}
