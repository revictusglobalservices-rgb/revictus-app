// Le portrait est fourni par le profil autorisé ; aucune image personnelle dans les sources publiques.
export default function TeamAvatar({nom,photo,online,pause=false,size=34}:{nom:string;photo?:string|null;online?:boolean;pause?:boolean;size?:number}){
 const image=typeof photo==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(photo)&&photo.length<=200000?photo:null;
 const avatarTones=[["var(--primary-bg)","var(--primary-hover)"],["var(--accent-2-bg)","var(--cobalt)"],["var(--normal-bg)","var(--emerald)"],["var(--lavender-bg)","var(--lavender)"],["var(--important-bg)","var(--amber)"]];
 const tone=avatarTones[Array.from(nom).reduce((n,c)=>n+c.charCodeAt(0),0)%avatarTones.length];
 return <span style={{width:size,height:size,display:"inline-block",position:"relative",flexShrink:0,verticalAlign:"middle"}} aria-label={online===undefined?undefined:online?"Online":pause?"En pause":"Offline"} role={online===undefined?undefined:"img"}>
 <span style={{width:"100%",height:"100%",borderRadius:"50%",overflow:"hidden",background:tone[0],color:tone[1],display:"flex",alignItems:"center",justifyContent:"center",fontSize:Math.round(size*.36),fontWeight:700,lineHeight:1}}>{image?<img src={image} alt="" style={{display:"block",width:"100%",height:"100%",objectFit:"cover",borderRadius:"50%"}}/>:<svg className="rev-avatar-placeholder" width="100%" height="100%" viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="15" r="7" fill="currentColor" opacity=".82"/><path d="M7 40v-4a13 13 0 0 1 26 0v4" fill="currentColor" opacity=".82"/></svg>}</span>
 {online!==undefined&&<span aria-hidden="true" style={{position:"absolute",width:Math.max(10,Math.round(size*.30)),height:Math.max(10,Math.round(size*.30)),right:-1,bottom:-1,border:"2px solid var(--surface)",borderRadius:"50%",background:online?"var(--normal)":pause?"var(--important)":"var(--offline)"}}/>}
 </span>;
}
