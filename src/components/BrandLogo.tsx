// Identité visuelle fournie par Revictus, sans dépendance externe.
export default function BrandLogo({compact=false,className=""}:{compact?:boolean;className?:string}){
 return <svg className={className} viewBox={compact?"245 20 240 240":"0 0 720 410"} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Revictus Global Services" preserveAspectRatio="xMidYMid meet">
 <g transform="translate(207 10) scale(.65)">
    <g fill="#6F879F">
      <path d="M89 27c41 34 89 22 143 23 54 1 97 31 108 78 8 32 3 60-4 82-23-32-50-49-89-62-40-13-76-33-102-55 35 10 73 14 114 10-52-17-128-22-170-76Z"/>
      <path d="M68 132c37 12 68 37 85 69 15 28 12 65 13 95 2 20 8 38 13 50-22-21-58-43-80-66-22-24-32-52-32-85l1-63Z"/>
    </g>
    <path d="M183 176c42 12 76 40 104 76 32 41 63 78 128 97-44 9-86 1-117-18-40-24-59-61-77-96-14-26-27-47-38-59Z" fill="#15284B"/>
  </g>
 {!compact&&<>  <text x="360" y="330" fill="#15284B" fontFamily="'Playfair Display', Didot, 'Times New Roman', serif" fontSize="75" fontWeight="600" letterSpacing="10" textAnchor="middle">REVICTUS</text>
  <text x="360" y="375" fill="#6F879F" fontFamily="Montserrat, Arial, sans-serif" fontSize="20" fontWeight="400" letterSpacing="8" textAnchor="middle">GLOBAL SERVICES</text>
</>}
 </svg>;
}
