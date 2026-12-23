/* Original vector interiors. No remote assets. */
const Interior=(()=>{
  let serial=0;
  const colors=[
    ["#ded4bf","#b4a58c","#c69864","#93582f","#58341f","#79442c","#645936"],
    ["#acb39f","#798574","#f3d9ac","#b78558","#683a24","#d9a06a","#434c3b"],
    ["#d9b8a0","#b59175","#8e5e3d","#64412d","#3e2418","#512f25","#694936"],
    ["#d4d1cb","#a89f90","#dcab71","#af744b","#7a4726","#466050","#9a5d40"],
    ["#beb1a1","#9e9488","#604739","#41322b","#251d19","#ca8258","#525e46"],
    ["#c9b9a2","#a49179","#d49057","#945234","#45261a","#e2dbc8","#715039"]
  ];
  function interior(work,index,hero=false){
    const id="piece"+(++serial)+"-";
    const [wall,floor,top,face,dark,clay,leaf]=colors[(hero?0:index)%colors.length];
    const ns="http://www.w3.org/2000/svg";
    function make(tag,attrs,...children){
      const o=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))o.setAttribute(k,v);
      o.append(...children.flat());
      return o;
    }
    const root=make("svg",{viewBox:"0 0 640 520",role:"img","aria-label":work.title+" · "+work.material,preserveAspectRatio:"xMidYMid slice"});
    const fill=(name)=>"url(#"+id+name+")";
    const group=(transform,...items)=>make("g",{transform},...items);
    const box=(x,y,width,height,fill,rx=0)=>make("rect",{x,y,width,height,fill,rx});
    const p=(d,fill,opacity=1)=>make("path",{d,fill,opacity});
    const oval=(cx,cy,rx,ry,fill,opacity=1)=>make("ellipse",{cx,cy,rx,ry,fill,opacity});
    const stroke=(d,color,width=1,opacity=1)=>make("path",{d,stroke:color,fill:"none","stroke-width":width,opacity,"stroke-linecap":"round"});
    const ramp=(name,a,b,c)=>make("linearGradient",{id:id+name,x1:"0",x2:"100%",y1:"0",y2:"35%"},
      [a,b,c].map((s,i)=>make("stop",{offset:(i*50)+"%","stop-color":s})));
    const shadow=()=>make("g",{filter:fill("diffuse")},oval(342,435,232,26,"#382211",.28));
    const defs=make("defs",{},ramp("wood",top,face,dark),ramp("ceramic",clay,clay,"#38281b"),
      ramp("room",wall,wall,floor),ramp("floor",wall,floor,floor),
      make("filter",{id:id+"diffuse",x:"-30%",y:"-100%",width:"160%",height:"300%"},make("feGaussianBlur",{stdDeviation:9})),
      make("pattern",{id:id+"grain",width:110,height:12,patternUnits:"userSpaceOnUse"},
        stroke("M0 4Q20 1 36 4T110 4 M31 10Q57 6 79 10T110 10","#301f18",.8,.22),
        stroke("M0 5Q15 1 38 6T110 5","#fff5d0",1,.25)));
    function wood(x,y,w,h){
      return group("",box(x,y,w,h,fill("wood"),1),box(x,y,w,h,fill("grain"),1),
        stroke("M"+x+" "+y+" h"+w,"#fff6d8",1.3,.55));
    }
    function vase(x,y,scale,plant=true){
      const sprigs=plant?group("",stroke("M2 -32Q-8 -86 -86 -133 M1 -31Q-12 -103 32 -163 M1 -55Q14 -93 64 -121",leaf,2.1),
         p("M-54 -107Q-56 -144 -88 -140Q-86 -122 -54 -107 M-24 -79Q-51 -81 -62 -104Q-35 -102 -24 -79 M-34 -87Q-17 -111 -41 -131Z M11 -128Q-4 -141 3 -179Q21 -160 11 -128 M28 -157Q26 -193 68 -202Q54 -173 28 -157 M9 -114Q24 -141 51 -135Q38 -113 9 -114 M32 -99Q49 -126 85 -127Q67 -103 32 -99 M18 -84Q32 -103 55 -88Q42 -72 18 -84",leaf),
         p("M-71 -120Q-86 -163 -117 -157Q-101 -128 -71 -120 M-36 -94Q-71 -92 -80 -75Q-54 -73 -36 -94 M26 -148Q47 -172 70 -159Z M28 -96Q41 -144 29 -147Z",leaf,.72)):group("");
      return group("translate("+x+" "+y+") scale("+scale+")",oval(6,0,45,6,"#29190c",.36),sprigs,
          p("M-16 -65 L16 -65L15 -53 C16 -43 42 -35 37 -17 L30 -3Q0 5 -30 -3L-37 -17C-42 -35 -16 -43 -15 -53Z",fill("ceramic")),
          oval(0,-65,16,2,dark),stroke("M-26 -34Q-37 -23 -25 -8","white",4,.21));
    }
    function desk(bench=false,drawers=false){
      const y=bench?311:242;
      const frame=group("translate(0 "+y+") scale(1 "+((444-y)/202)+")",
        p("M157 -33L182 -33L167 165L147 165ZM466 -33H493L502 165H479Z",dark),
        p("M151 7H184L158 201H141ZM474 7H502L518 201H499Z",fill("wood")),
        p("M153 18H177L154 201H143ZM471 18H491L514 201H498Z",face),
        p("M489 18H502L518 201H513Z",dark),
        wood(148,7,351,26),p("M110 0L175 -47H551L531 0Z",top),p("M110 0L175 -47H551L531 0Z",fill("grain")),
        wood(110,0,421,17),p("M531 0L551 -47V-31L531 17Z",dark));
      if(drawers)frame.append(box(172,18,293,53,dark),wood(173,18,134,48),wood(309,18,156,48),oval(239,38,5,4,dark),oval(389,38,5,4,dark));
      return group("",frame,bench?group("",box(158,287,156,23,clay,12),vase(451,292,.7,false)):vase(402,215,.82));
    }
    function chair(stool=false){
      return group("",p("M214 265H233L218 424H204ZM380 262H401L419 416H405Z",dark),
        stool?group(""):group("",p("M216 282L198 137L217 136L233 280ZM387 280L402 125H420L402 280Z",fill("wood")),
          p("M175 114Q301 50 444 116L432 176Q319 126 186 175Z",fill("wood")),p("M175 114Q301 50 444 116L432 176Q319 126 186 175Z",fill("grain")),
          stroke("M176 114Q301 50 444 116",top,5)),
        p("M218 284H246L214 453H197ZM392 278H424L446 449H428Z",fill("wood")),
        p("M229 319H413V335H225Z",dark),oval(318,277,125,39,fill("wood")),oval(318,260,125,39,top),oval(318,260,125,39,fill("grain")),
        stool?group(""):oval(318,255,109,32,clay));
    }
    function cabinet(open=false){
      const shelves=[];
      for(let i=0;i<3;i++){
        const y=205+i*94;
        shelves.push(wood(150,y,345,11),vase(214+i*95,y,.65,false),box(364-i*62,y-37,48,37,clay,2),box(369-i*62,y-42,38,5,top));
      }
      return group("",box(168,274,16,166,dark),box(457,274,16,166,dark),
        p("M150 122L193 97H523L496 122Z",top),p("M496 122L523 97V376L496 408Z",dark),
        box(150,122,346,286,dark),wood(150,122,12,286),wood(484,122,12,286),wood(150,122,346,9),
        open?group("",shelves):group("",wood(150,124,170,284),wood(323,124,173,284),oval(299,263,7,7,dark),oval(345,263,7,7,dark),vase(248,110,.48,false)));
    }
    function light(){
      return group("",oval(320,432,82,16,dark),box(315,136,10,296,fill("wood")),oval(320,205,126,21,"#fff3c9"),
        p("M194 205L246 73H394L446 205Z",fill("ceramic")),oval(320,73,74,9,dark));
    }
    function art(){
      return group("",box(186,69,268,306,dark),box(195,78,250,288,"#faf5dc"),
        oval(324,185,78,78,clay),p("M231 320V202Q331 134 408 287V320Z",leaf));
    }
    const subject={table:()=>desk(),desk:()=>desk(false,true),bench:()=>desk(true),stool:()=>chair(true),chair:()=>chair(),
       cabinet:()=>cabinet(),shelf:()=>cabinet(true),lamp:light,print:art,vase:()=>vase(320,426,1.9)}[work.scene]||chair;
    root.append(defs,box(0,0,640,520,fill("room")),box(0,361,640,159,fill("floor")),
       p("M0 0H107L0 297ZM123 0H253L78 360H0V316ZM272 0H420L230 360H96ZM442 0H558L369 360H255Z","#fff5ce",.32),
       p("M78 361L0 412V484L215 361H107ZM231 361H362L91 520H0V496Z","#fff7dc",.31),
       stroke("M0 360H640",wall,5),shadow());
    if(hero)root.append(group("translate(458 -6) scale(.38)",art()),vase(576,403,.94));
    root.append(subject());
    return root;
  }
  return interior;
})();
