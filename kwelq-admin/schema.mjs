// Shared descriptors. Permission and write checks run in the server.
export const sites={agency:'Kwelq Agency',store:'N3X Store',docs:'Documentation',support:'Customer Support'};
export const common=['Page','Section','Hero','Navigation','Footer','Button','Banner','Announcement','FAQ','Social','Contact','Legal','Blog','Review','Media','Theme','Redirect','Settings','Assistant','Feedback settings'];
export const kinds={
 agency:['Service','Service category','Service package','Portfolio','Case study','Technology','Development process','Team','Testimonial','Enquiry','Quote request','Contact form','Availability','Open source','Product'],
 store:['Product','Category','Game','Collection','Bundle','Comparison','Recommendation','Resource','Conflict'],
 docs:['Article','Category','Installation','Troubleshooting','Feedback'],
 support:['Ticket','Ticket category','Saved reply','Knowledge base','Business hours','Contact channel','Feedback']};
export const restricted=['Ticket','Ticket category','Saved reply','Enquiry','Quote request','Contact form','Conflict','Assistant','Feedback settings','Review','Testimonial','Feedback','Bundle','Product','Resource','Comparison','Recommendation'];
export const roleNames=['Owner','Administrator','Store Manager','Content Editor','Documentation Editor','Support Agent','Reviewer','Read-only Auditor'];
export const reviews=['Review','Feedback','Testimonial'];
export const roles={
 'Administrator':'*','Store Manager':['Product','Category','Game','Collection','Bundle','Comparison','Recommendation','Resource','Conflict','Media','FAQ','Banner'],
 'Content Editor':['Page','Section','Hero','Button','Banner','Announcement','FAQ','Blog','Media','Service','Portfolio','Service category','Case study','Installation','Troubleshooting','Knowledge base','Article'],
 'Documentation Editor':['Article','Category','Installation','Troubleshooting','Page','Section','FAQ','Media','Feedback'],
 'Support Agent':['Ticket','Saved reply','Ticket category','Knowledge base','FAQ','Feedback','Business hours','Contact channel','Media'],
 'Reviewer':[...reviews,'Feedback settings']
};
export function can(role,site,kind,write=false){
 if(!Object.hasOwn(sites,site)||![...common,...kinds[site]].includes(kind))return false;
 if(role==='Owner')return true;
 if(role==='Read-only Auditor')return !write&&!['Ticket','Enquiry','Contact form','Quote request','Assistant'].includes(kind);
 const allow=roles[role];
 if(!allow||allow!=='*'&&!allow.includes(kind))return false;
 if(role==='Store Manager'&&site!=='store'||role==='Documentation Editor'&&site!=='docs'||role==='Support Agent'&&site!=='support')return false;
 return true;
}
export const categories=['FiveM','RedM','Other games','Scripts','Maps','MLO','Vehicles','Clothing','EUP','Props','Weapons & gameplay','UI & HUD','Frameworks','Server packs','Developer tools','Discord resources','Automation','Free resources','Bundles','Featured collections'];
export const services=['Website development','Web application development','AI development','AI project repair','VPS management','Cloud deployment','DevOps','Server administration','n8n automation','Discord bot development','FiveM development','Game server development','Database development','Custom software','API integration','Technical consultation'];
export const theme={
 brand:['Brand colour','color','#163fe5'],accent:['Accent colour','color','#17409e'],paper:['Background','color','#ffffff'],ink:['Text','color','#152034'],
 font:['Typography',['Original','System','Serif','Monospace'],'Original'],mode:['Appearance',['Custom','Light','Dark'],'Custom'],
 logo:['Logo','image'],favicon:['Favicon','image'],backdrop:['Background art','image'],hero:['Hero art','image'],
 button:['Button shape',['Rounded','Square','Pill'],'Rounded'],card:['Cards',['Border','Flat','Shadow'],'Border'],spacing:['Section spacing · px','number','32'],radius:['Corners · px','number','12'],
 navigation:['Navigation',['Original','Static','Sticky'],'Original'],footer:['Footer',['Original','Compact','Contrast'],'Original'],
 intensity:['Animation',['Original','Subtle','Off'],'Original'],density:['Particles · %','number','100'],sculpture:['3D artwork',['Interactive','Static','Off'],'Interactive'],
 hover:['Hover effects','check',true],scroll:['Scroll animation','check',true],transitions:['Page transitions','check',true],
 music:['Music · click to play','audio'],sound:['Button sound · opt-in','audio'],film:['Hero video · click to play','video']
};
export const product={source:['Origin',['Original Kwelq','External authorized','Future Stripe candidate','Tebex','Approved GitHub'],'Original Kwelq'],mapping:['Linked catalogue ID','catalogue'],
 availability:['Availability',['Held','Review requested','Unavailable'],'Held'],framework:['Compatibility'],dependencies:['Dependencies','area'],release:['Version'],changes:['Changelog','area'],guide:['Installation','area'],docs:['Documentation path'],support:['Support path'],license:['Licence'],proof:['Ownership reference'],related:['Related IDs and recommendations'],gallery:['Screenshots in order','gallery'],poster:['Trailer poster','image'],trailer:['Trailer','video'],youtube:['YouTube video ID'],captions:['Captions / transcript','area'],before:['Before','image'],after:['After','image']};
const rating={rating:['Stars · 1–5','number','5'],moderation:['Moderation',['Pending','Approved','Rejected','Reported','Spam'],'Pending'],consent:['Demo consent','check'],transaction:['Evidence reference · never verifies a purchase'],response:['Local reply','area'],mapping:['Product','catalogue']};
const article={mapping:['Product','catalogue'],release:['Version'],steps:['Installation / diagnostic steps','area']};
const ticket={priority:['Priority',['Normal','Low','High','Urgent'],'Normal'],stage:['Progress',['New','Assigned','Waiting','Escalated','Resolved'],'New'],agent:['Local assignee'],attachment:['Attachment','media'],history:['Conversation and internal notes','thread']};
export const extras={
 Theme:theme,Product:product,Resource:{...product,revision:['Pinned revision'],credit:['Developer attribution'],placement:['Placement'],approval:['Local decision',['Pending','Retain','Exclude'],'Pending']},
 Conflict:{mapping:['Package','catalogue'],resolution:['Local decision',['Unresolved','Keep recorded price','Investigate source','Await evidence'],'Unresolved'],proof:['Resolution reference']},
 Review:rating,Testimonial:rating,Feedback:rating,Ticket:ticket,Enquiry:ticket,'Quote request':ticket,'Contact form':ticket,
 Article:article,Installation:article,Troubleshooting:article,'Knowledge base':article,
 Media:{alt:['Alternative text or media description'],license:['Licence'],owner:['Rights holder'],proof:['Permission reference'],folder:['Folder'],file:['Stored file','upload']},
 Assistant:{enabled:['Enable local mock','check'],kill:['Emergency off','check',true],avatar:['Avatar','image'],greeting:['Greeting'],instructions:['Instructions','area'],sources:['Knowledge sources'],languages:['Languages'],voice:['Voice preference'],limit:['Daily limit','number','20'],budget:['Monthly USD ceiling · simulated','number','0'],rate:['Requests per minute','number','5'],retention:['Retention days · maximum','number','0'],escalation:['Escalation path']},
 Settings:{online:['Workspace visible','check',true],analytics:['Analytics preference',['Off','Local counters only'],'Off'],robots:['Robots policy',['Disallow all'],'Disallow all'],canonical:['Preferred origin'],locale:['Language'],hours:['Operating hours'],contact:['Contact channel']},
 'Feedback settings':{wall:['Animate demo wall','check'],speed:['Seconds per row','number','45'],rows:['Rows','number','2'],minimum:['Minimum stars','number','1']},
 Service:{cost:['Price text'],stack:['Technology stack']},'Service package':{cost:['Price text'],scope:['Scope','area']},
 Portfolio:{proof:['Project source'],stack:['Technology stack']},'Case study':{proof:['Evidence'],stack:['Technology stack']},
 Bundle:{members:['Product IDs','catalogueList']},Comparison:{members:['Product IDs','catalogueList']},Recommendation:{members:['Product IDs','catalogueList']},
 Category:{parent:['Parent category','parent']},Collection:{members:['Members','catalogueList']},Game:{parent:['Parent category','parent']},
 Redirect:{destination:['Destination path']},Navigation:{location:['Area',['Main','Footer'],'Main']},
};
export const basic={title:['Title'],summary:['Short description','area'],body:['Content · Markdown','area'],path:['Page or placement path'],action:['Button label'],url:['Link'],category:['Category'],tags:['Tags'],icon:['Icon'],image:['Cover','image'],alt:['Image description'],video:['Video','video'],order:['Order','number','100'],featured:['Featured','check'],enabled:['Enabled','check',true],when:['Schedule','datetime-local']};
export const seo={seoTitle:['Page title'],description:['Meta description','area'],canonical:['Canonical URL'],ogTitle:['Social title'],social:['Social preview','image']};
export function fields(kind){return {...basic,...seo,...extras[kind],...((pages.includes(kind)||['Hero','Section'].includes(kind))?{replace:['Replace template content','check']}: {})}}
export function defaults(kind){
 return Object.fromEntries(Object.entries(fields(kind)).map(([k,[,type,initial]])=>[k,initial??(type==='check'?false:'')]));
}
export const statuses=['Draft','Published','Hidden','Scheduled','Archived'];
export function active(r){return !!r&&r.data.enabled!==false&&(r.status==='Published'||r.status==='Scheduled'&&Date.parse(r.data.when+(/Z$/.test(r.data.when)?'':'Z'))<=Date.now())}
export const pages=['Page','Article','Installation','Troubleshooting','Knowledge base','Blog','Legal','Service','Portfolio','Case study'];
export function readableColor(hex){
 const mix=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return mix[0]*.2126+mix[1]*.7152+mix[2]*.0722;
}
export function ratio(a,b){const x=readableColor(a),y=readableColor(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
