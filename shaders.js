// Everything the graphics card runs. World space is the game's own: X forward, Y right, Z up, metres.
export const LIGHT = `
uniform vec3 uEye, uSun, uSunCol, uSkyTop, uSkyLow, uGround, uFogCol; uniform vec4 uFog; // thickness, how fast it thins upwards, rain, clock
uniform mat4 uShadow[2]; uniform highp sampler2DArrayShadow uShadowMap; uniform float uShadowOn;
uniform vec4 uLamp[10]; uniform vec3 uLampCol[10]; uniform int uLamps; // small lights: place and reach
uniform vec3 uBeamAt[2], uBeamDir, uBeamCol[2];
const float PI=3.14159265;
float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 sky(vec3 d){ float up=max(d.z,0.); vec3 c=mix(uSkyLow,uSkyTop,1.-exp(-up*3.6)); float s=max(dot(d,uSun),0.); c+=uSunCol*(pow(s,8.)*.045+pow(s,80.)*.10); return mix(c,uGround*.9,smoothstep(.02,-.12,d.z)); }
float shade(vec3 P,vec3 N){
 if(uShadowOn<.5) return 1.;
 for(int k=0;k<2;k++){ vec4 q=uShadow[k]*vec4(P+N*(k==0?.05:.30),1.); vec3 s=q.xyz*.5+.5; vec2 e=abs(s.xy-.5);
  if(max(e.x,e.y)<.485&&s.z<1.){ float a=0.,t=1./2048.; s.z-=k==0?.0008:.0016; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) a+=texture(uShadowMap,vec4(s.xy+vec2(i,j)*t*1.2,float(k),s.z)); a/=9.; return k==1?mix(a,1.,smoothstep(.40,.485,max(e.x,e.y))):a; } }
 return 1.; }
vec3 fogged(vec3 c,vec3 P){ vec3 v=P-uEye; float l=length(v); vec3 d=v/l; float a=uFog.x*exp(-max(uEye.z,-5.)*uFog.y); float k=abs(d.z)<.001?l:(1.-exp(-l*d.z*uFog.y))/(d.z*uFog.y); float f=1.-exp(-a*max(k,0.));
 vec3 g=uFogCol+uSunCol*pow(max(dot(d,uSun),0.),6.)*.10; c=mix(c,g,min(f,.985)); return dot(c,vec3(1.))<900.?c:g; } // a broken number would leave a black hole with a glow around it
float SP=.04;
vec3 brdf(vec3 N,vec3 V,vec3 L,vec3 base,float metal,float rough){ vec3 H=normalize(V+L); float nl=max(dot(N,L),0.), nv=max(dot(N,V),.04), nh=max(dot(N,H),0.), a=max(rough*rough,.012), a2=a*a, d=nh*nh*(a2-1.)+1.; float D=a2/(PI*d*d), k=a*.5, G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);
 vec3 F0=mix(vec3(SP),base,metal), F=F0+(1.-F0)*pow(1.-clamp(dot(V,H),0.,1.),5.); return (base*(1.-metal)*(1.-F)+D*G*F*PI)*nl; }
vec3 lit(vec3 P,vec3 N,vec3 V,vec3 base,float metal,float rough,float ao,float shadow){
 vec3 c=uSunCol*brdf(N,V,uSun,base,metal,rough)*shadow;
 vec3 up=mix(uGround,mix(uSkyLow,uSkyTop,.55),N.z*.5+.5); c+=base*(1.-metal)*up*ao;
 vec3 F0=mix(vec3(SP),base,metal); float nv=clamp(dot(N,V),0.,1.); vec3 F=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.); vec3 R=reflect(-V,N); R=normalize(mix(R,N,rough*rough)); c+=mix(sky(R),up,rough)*F*ao*(1.-rough*.75);
 for(int i=0;i<uLamps;i++){ vec3 l=uLamp[i].xyz-P; float d=length(l), q=clamp(1.-d/uLamp[i].w,0.,1.); if(q>0.) c+=uLampCol[i]*brdf(N,V,l/d,base,metal,rough)*q*q/(1.+d*d*.06); }
 for(int i=0;i<2;i++) if(uBeamCol[i].x>0.){ vec3 l=uBeamAt[i]-P; float d=length(l); l/=d; float a=dot(-l,uBeamDir); float w=smoothstep(.80,.985,a)*.75+smoothstep(.965,.998,a); c+=uBeamCol[i]*brdf(N,V,l,base,metal,max(rough,.2))*w/(1.+d*d*.0045); }
 return c; }
vec3 litS(vec3 P,vec3 N,vec3 V,vec3 b,float m,float r,float ao,float s,float f0){ SP=f0; return lit(P,N,V,b,m,r,ao,s); }
`;
const V = s => "#version 300 es\nprecision highp float; precision highp int;\n" + s, F = s => "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray;\nout vec4 O;\n" + s;
const OFF = `uniform mat4 uVP;`;
// Turns a flat place in a square into depth for the shadow pass, everything else is shared.
export const ground = {
	v: V(OFF + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; out vec3 P,N; out vec4 C; void main(){ P=aP; N=aN; C=aC; gl_Position=uVP*vec4(aP,1.); }`),
	f: F(LIGHT + `in vec3 P,N; in vec4 C; uniform sampler2DArray uD,uM; uniform float uKind,uWet,uFar; // 0 forest 1 snow 2 canyon 3 valley 4 coast 5 volcano 6 city 7 lake 8 dunes 9 blossom
vec3 strata(vec3 W,vec3 N){ vec2 h=W.xy; float z=W.z+1.6*vn(h/38.)+.5*vn(h/9.); float a=vn(vec2(z*.62,3.)),b=vn(vec2(z*2.3,9.)),c=vn(vec2(z*7.1,5.));
 vec3 col=mix(vec3(.36,.105,.040),vec3(.54,.215,.085),a); col=mix(col,vec3(.66,.42,.25),smoothstep(.66,.80,b)); col=mix(col,vec3(.20,.055,.028),smoothstep(.70,.86,vn(vec2(z*1.1,21.))));
 float k=smoothstep(.35,.65,N.x*N.x/max(dot(N.xy,N.xy),1e-4)); float side=mix(h.x,h.y,k); float bend=2.2*vn(vec2(z*.13,side*.07))+.7*vn(vec2(z*.5,side*.3)); float gap=min(abs(vn(vec2(side*.16+bend*.5,z*.035))-.5)*1.6,abs(vn(vec2(side*.47+bend+7.,z*.09+3.))-.5)*2.6); float sh=vn(vec2(side*.11+bend*.3,z*.13))*.6+vn(vec2(side*.7,z*.6))*.4;
 return col*(.74+.30*c)*mix(.80,1.14,sh)*mix(.74,1.,smoothstep(0.,.05,gap)); }
void main(){ vec2 w=P.xy; vec3 n=normalize(N), g0=n, V=normalize(uEye-P); float dist=length(uEye-P); int kind=int(uKind+.5);
 if(uFar>.5){ // the mountains: red is bare rock, green is snow
  float wv=vn(w/95.)*.6+vn(w/31.)*.4; vec3 q=P*.021; float e=.06; vec2 A=vec2(q.x+q.z*.6,q.y-q.z*.5); float h0=0.,hx=0.,hy=0.,am=1.; for(int i=0;i<4;i++){ float cut=1.-smoothstep(1400.,3600.,dist*float(i+1)*.35); h0+=am*abs(vn(A)-.5)*cut; hx+=am*abs(vn(A+vec2(e,0))-.5)*cut; hy+=am*abs(vn(A+vec2(0,e))-.5)*cut; A=A*2.1+3.7; e*=2.1; am*=.55; } if(kind!=8&&kind!=6) n=normalize(n+vec3(h0-hx,h0-hy,0.)*mix(1.6,5.5,C.r)); float fine=clamp(h0*1.5,0.,1.), v=mix(dot(strata(P,n),vec3(.35,.5,.3)),.22,smoothstep(500.,1800.,dist)); vec3 g=vec3(1.02,.97,.90)*(.04+v*.50)*(.55+.9*fine)*mix(vec3(1.),vec3(1.12,.98,.84),wv); vec3 wood=mix(vec3(.022,.038,.016),vec3(.052,.072,.026),wv*.8+fine*.3), base=mix(wood,g,C.r); base=mix(base,vec3(.72,.77,.84),C.g);
  if(kind==1||kind==7) base=mix(mix(vec3(.72,.77,.84),vec3(.045,.060,.050),smoothstep(.45,.62,vn(w*.02)*.5+vn(w*.09)*.5)*.7*(1.-C.g*.6)),g*.8,C.r);
  if(kind==2){ base=mix(vec3(.50,.215,.09),strata(P,n),clamp((.90-n.z)*6.,0.,1.)); } if(kind==5) base=mix(vec3(.022,.020,.019),g*.28,C.r); if(kind==8) base=mix(vec3(.50,.305,.150),vec3(.66,.445,.250),wv); if(kind==9||kind==4||kind==3) base=mix(mix(vec3(.075,.105,.030),wood,.45),g,C.r); if(kind==4&&P.z<1.5) base=vec3(.05,.08,.06); if(kind==6) base=vec3(.03);
  vec3 c=lit(P,n,V,base,0.,.95,1.,shade(P,n)); O=vec4(fogged(c,P),1.); return; }
 float big=texture(uD,vec3(w/47.,4.)).g; float road=clamp((C.r+big*1.6)*3.5-2.52,0.,1.), lawn=clamp((C.g+big*1.6)*3.-2.16,0.,1.), rut=C.b;
 vec3 gA=texture(uD,vec3(w/3.1,0.)).rgb, gB=texture(uD,vec3(w/4.3,1.)).rgb, gC=texture(uD,vec3(w/2.7,2.)).rgb*vec3(.80,.86,.70), gD=texture(uD,vec3(w/2.3,3.)).rgb*vec3(.56,.76,.46);
 vec3 mA=texture(uM,vec3(w/3.1,0.)).rgb, mB=texture(uM,vec3(w/4.3,1.)).rgb, mC=texture(uM,vec3(w/2.7,2.)).rgb, mD=texture(uM,vec3(w/2.3,3.)).rgb;
 vec3 base=mix(mix(gC,gD,lawn),mix(gA,gB,rut),road)*mix(vec3(.72,.70,.66),vec3(1.25,1.2,1.12),clamp(big*3.2,0.,1.)), m=mix(mix(mC,mD,lawn),mix(mA,mB,rut),road);
 float soak=uWet*mix(.75,1.,road), bump=1., mark=1.-C.a, spec=.36+.64*clamp(soak*.6,0.,1.); float a5=vn(w/5.2);
 vec3 des=vec3(.3,.5,.2);
 if(kind==2){ base=mix(dot(base,des)*4.6*mix(vec3(.62,.27,.115),vec3(.70,.37,.19),road),strata(P,n),clamp((.90-g0.z)*6.,0.,1.)); }
 else { float lush=kind==3?1.:kind==4?.55:kind==9?.4:0.; base*=mix(vec3(1.),mix(mix(vec3(.42,.52,.36),vec3(.36,.54,.31),lawn),vec3(.66,.60,.55),road),lush);
  float st=clamp((.80-g0.z+.12*vn(w/1.6))*6.,0.,1.); if(st>0.){ vec3 c=vec3(1.02,.97,.90)*(.055+dot(strata(P,n),vec3(.35,.5,.3))*.62); c=mix(c,c*vec3(.62,.85,.42),.6*smoothstep(.5,.75,vn(w/2.3+P.z/1.9))); base=mix(base,c,st); } }
 vec3 glow=vec3(0.); float tone=dot(base,des), white=0., ice=0., crack=0., pool=smoothstep(.56,.64,vn(w/3.3)*.62+vn(w/.9+7.)*.26+vn(w/.31)*.12+.10*rut)*road*smoothstep(.45,1.,uWet);
 if(kind==5){ base=mix(vec3(.19,.175,.17),vec3(.46,.41,.385),road)*tone; float a=abs(vn(w/2.1+vn(w/.7)*.4)-.5), b=abs(vn(w/.85+5.)-.5), k=(1.-smoothstep(0.,.05,a))+.6*(1.-smoothstep(0.,.05,b)), h=clamp(mark*1.25-.12,0.,1.); glow=vec3(9.,1.7,.16)*k*h*h*(.75+.25*sin(uFog.w*1.3+w.x))*(1.-road)*.7; }
 if(kind==8){ float a=vn(w/23.)*.6+vn(w/3.1)*.3+vn(w/.07)*.1, q=(w.x*.94+w.y*.34)*36.+vn(w/.9)*7., f=1.-smoothstep(14.,45.,dist); vec3 c=mix(vec3(.50,.305,.150),vec3(.66,.445,.250),a)*(1.+.07*sin(q)*(1.-road)*f); base=mix(c,c*vec3(.74,.70,.66),road*(.55+.45*rut)); n=normalize(n+vec3(vec2(-.94,-.34)*cos(q)*.30*(1.-.8*road)*f,0.)); bump=0.; }
 if(kind==6){ float a=vn(w/.031)*.5+vn(w/.6)*.5, pa=smoothstep(.62,.66,a5); vec3 t=vec3(.030,.031,.034)*(.65+.7*a)*mix(1.,.72,pa); vec2 q=abs(fract(w/1.2)-.5); float gap=smoothstep(.485,.495,max(q.x,q.y))*(1.-smoothstep(25.,60.,dist)); vec3 p=vec3(.125,.122,.118)*(.7+.35*h21(floor(w/1.2))+.25*a)*(1.-.6*gap); base=mix(p,t,road); bump=.25; }
 if(kind==1||kind==7){ ice=kind==7?mark:0.; float a=vn(w/1.4)*.5+vn(w/.37)*.3+vn(w/.11)*.2; white=clamp(1.25-road*(.28+.75*rut)*smoothstep(.36,.70,a)-clamp(.86-g0.z,0.,1.)*2.4,0.,1.);
  if(ice>0.){ float A=abs(vn(w/8.2+vn(w/2.6)*.35)-.5),B=abs(vn(w/3.1+9.)-.5),D=abs(vn(w/.97+3.)-.5); crack=clamp((1.-smoothstep(0.,.018,A))+.55*(1.-smoothstep(0.,.022,B))+.22*(1.-smoothstep(0.,.03,D)),0.,1.); base=mix(base,mix(vec3(.022,.075,.105),vec3(.075,.165,.215),vn(w/13.)*.6+vn(w/2.1)*.4)+crack*vec3(.40,.47,.52),ice); white*=1.-ice*clamp(road*1.1+.25+.9*smoothstep(.42,.62,vn(w/9.)*.65+vn(w/1.7)*.35),0.,1.); } }
 if(kind==9){ vec2 c=(vec2(w.x*.83-w.y*.56,w.x*.56+w.y*.83)+.18*vec2(vn(w/.31),vn(w.yx/.27+9.)))/.065, i=floor(c); float s=h21(i),a=h21(i+71.)*6.283; vec2 d=fract(c)-.5-.44*vec2(h21(i+13.)-.5,h21(i+37.)-.5); d=vec2(d.x*cos(a)-d.y*sin(a),d.x*sin(a)+d.y*cos(a)); float near=step(.55,s)*smoothstep(.30,.22,length(d*vec2(1.,1.7))); base=mix(base,vec3(.80,.42,.54),mix(near,.075,smoothstep(5.,15.,dist))*smoothstep(.36,.70,vn(w/5.2)*.7+vn(w/1.2)*.3)*(1.-.45*road)*step(.8,g0.z)); }
 base*=mix(1.,.52,soak); base=mix(base,base*.45,pool); vec3 flake=mix(vec3(.66,.72,.82),vec3(.86,.89,.94),vn(w/2.1)*.6+vn(w/.19)*.4); base=mix(base,mix(flake,vec3(.50,.55,.62),road*(.42+rut*.3)),white);
 float rough=mix(mix(mix(mix(.82,1.,m.b),.42,soak*.8),.03,pool),.72,white), bare=ice*(1.-white); rough=mix(rough,mix(.16,.55,crack),bare); bump*=mix(1.,.45,white)*(1.-bare); spec=mix(mix(spec,1.,pool),.6,white); spec=mix(spec,1.,bare);
 float far=smoothstep(40.,160.,dist); n=normalize(n+vec3((m.rg*2.-1.)*vec2(1.,1.)*bump*(1.-far)*.9,0.));
 if(pool>0.){ vec2 q=vec2(0.); if(dist<40.) for(int k=0;k<2;k++){ float f=float(k); vec2 u=w/(k==1?.17:.26)+f*9.7, c=floor(u); float h=h21(c+f*31.), t=fract(uFog.w*(1.1+.5*h)+h*9.); vec2 o=.3+.4*vec2(h21(c+3.1),h21(c+57.3)), d=fract(u)-o; float l=length(d), r=t*.42; q+=d/max(l,.01)*sin((l-r)*48.)*exp(-pow((l-r)*16.,2.))*(1.-t); } n=normalize(mix(n,vec3(q*.55*uFog.z,1.),pool)); }
 float s=shade(P,g0); vec3 c=litS(P,n,V,base,0.,rough,1.,s,.08*spec*.5)+glow; O=vec4(fogged(c,P),1.); }`) };

// Plants: one mesh, many places. Leaf kinds: 0 bark, 1 needles, 2 petals, 3 grass, 4 leaves with a picture, 5 stone
const PLANT = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT; layout(location=3) in vec4 aC; layout(location=4) in vec4 aI; layout(location=5) in vec4 aJ; // place+size, turn, tilt, tint
uniform vec4 uWind; uniform vec3 uFrom; out vec3 P,N,C; out vec2 T; out float L,FD;
void place(){ FD=length(uFrom-aI.xyz); L=floor(aC.a*255.+.5); vec3 p=aP.xzy*aI.w, n=aN.xzy; float s=sin(aJ.x), c=cos(aJ.x), t=aJ.y; p=vec3(p.x+p.z*t,p.y,p.z-p.x*t); p=vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z); n=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);
 float h=p.z, k=sin(uWind.x*1.3+aI.x*.11+aI.y*.07), q=sin(uWind.x*3.1+aP.x*3.+aP.z*2.+aI.x); if(L==3.){ p.xy+=vec2(.10,.05)*(k+.5*q)*uWind.y*h*h*2.2; } if(L>2.5&&L<4.5){ float near=smoothstep(1.1,2.5,length(aI.xy-uWind.zw)); p.z*=mix(.12,1.,near); } if(L==3.){} else if(L<4.5&&L>0.||h>1.) p.xy+=vec2(1.,.4)*uWind.y*(k*.006*h*h*.18+q*.012*step(.5,L)*min(h,3.));
 P=p+aI.xyz; N=n; T=aT; C=aC.rgb*aJ.z; }`;
export const plant = {
	v: V(OFF + PLANT + `void main(){ place(); gl_Position=uVP*vec4(P,1.); }`),
	f: F(LIGHT + `in vec3 P,N,C; in vec2 T; in float L,FD; uniform sampler2D uTex,uBark; uniform float uSnow,uKind,uBake; uniform vec2 uCut;
void main(){ vec3 base=C, n=normalize(N), V=normalize(uEye-P); float rough=.85, thru=0., k=floor(L+.5); float d=length(uEye-P); if(uCut.y>0.&&FD>uCut.x+uCut.y*h21(gl_FragCoord.xy)&&uBake<.5) discard;
 if(k==1.){ vec4 t=texture(uTex,T); if(t.a<.32) discard; base=t.rgb*C*.55; thru=.5; } else if(k==0.){ base=texture(uBark,T).rgb*C*1.1; } else if(k==2.){ base=C*vec3(.95,.62,.72); thru=.75; rough=.7; } else if(k==3.){ base=uKind==2.||uKind==8.?dot(C,vec3(.3,.5,.2))*vec3(3.1,2.2,1.):C*1.25*vec3(1.,1.,.88); thru=.7; n=normalize(n+vec3(0,0,1.6)); } else if(k==4.){ vec3 t=texture(uTex,T).rgb; if(dot(t,vec3(1.))<.05) discard; base=t*vec3(.75,.85,.6); thru=.5; if(uKind==2.||uKind==8.) base=vec3(dot(t,vec3(.4)))*vec3(1.1,.75,.40); } else if(k==5.){ base=texture(uTex,T).rgb; if(uKind==2.||uKind==8.) base=vec3(dot(base,vec3(.45)))*vec3(1.25,.60,.32); if(uKind==5.) base*=.22; if(uKind==1.||uKind==7.) base*=.7; }
 if(!gl_FrontFacing&&k!=0.&&k!=5.) n=mix(n,-n,step(1.5,k)); if(uSnow>0.&&k<5.5&&k!=3.){ float s=smoothstep(.20,.75,n.z+.45*(vn(P.xy*2.+P.z)-.5))*uSnow; base=mix(base,vec3(.76,.81,.88),s*(k==0.?.15:.42)); }
 if(uBake>.5){ O=vec4(uBake>1.5?n*.5+.5:sqrt(base),1.); return; }
 float s=shade(P,n), low=k==1.?mix(.55,1.,clamp(length(C)*.6,0.,1.)):.85; vec3 c=lit(P,n,V,base,0.,rough,low,s); c+=uSunCol*base*thru*pow(max(dot(-V,uSun)*.5+.5,0.),3.)*s*.65; O=vec4(fogged(c,P),1.); }`),
	sv: V(OFF + PLANT + `void main(){ place(); gl_Position=uVP*vec4(P,1.); }`), sf: F(`in vec3 P,N,C; in vec2 T; in float L; uniform sampler2D uTex; void main(){ if(L>.5&&L<1.5&&texture(uTex,T).a<.32) discard; O=vec4(1.); }`) };

// Far trees are pictures of the near ones, taken once at the start.
export const card = {
	v: V(OFF + `layout(location=0) in vec2 aP; layout(location=4) in vec4 aI; layout(location=5) in vec4 aJ; uniform vec3 uEye,uSide; uniform vec4 uCards[4]; uniform vec2 uCut; out vec3 P; out vec2 T; out float C,D,K; out vec3 S; // cards: half width, height, bottom, column
void main(){ vec4 k=uCards[int(aJ.w+.5)]; vec3 to=uEye-aI.xyz; D=length(to); K=aJ.w; vec3 s=dot(uSide,uSide)>0.?uSide:normalize(vec3(-to.y,to.x,0.)); S=s; float x=aP.x*2.-1.; P=aI.xyz+s*x*k.x*aI.w+vec3(0,0,(k.z+aP.y*k.y)*aI.w); float m=fract(aJ.x*7.)>.5?1.:-1.; T=vec2((k.w+.5+x*m*.5)/4.,aP.y); S*=m; C=aJ.z; gl_Position=uVP*vec4(P,1.); if(D<uCut.x-1.) gl_Position=vec4(0,0,-9,1); }`),
	f: F(LIGHT + `in vec3 P,S; in vec2 T; in float C,D,K; uniform sampler2D uPic,uPicN; uniform vec2 uCut; uniform float uSnow,uKind; void main(){ vec4 t=texture(uPic,T); if(t.a<.42) discard; if(D<uCut.x+uCut.y*h21(gl_FragCoord.xy)) discard; vec3 b=t.rgb/max(t.a,.01); b*=b*C; vec3 q=texture(uPicN,T).rgb/max(t.a,.01)*2.-1.; vec3 V=normalize(uEye-P); vec3 n=normalize(S*q.x+normalize(vec3(V.xy,0.))*max(-q.y,.15)*.9+vec3(0,0,q.z+.25));
 float s=mix(shade(P+V*.8,n),1.,.25); vec3 c=lit(P,n,V,b,0.,.9,mix(.55,1.,T.y),s); c+=uSunCol*b*.4*pow(max(dot(-V,uSun)*.5+.5,0.),3.)*s*(uKind==5.?0.:1.); O=vec4(fogged(c,P),1.); }`),
	sf: F(`in vec2 T; uniform sampler2D uPic; void main(){ if(texture(uPic,T).a<.45) discard; O=vec4(1.); }`) };

// Boxes, posts, houses and signs. Kinds: 0 plain, 1 glowing, 2 house, 3 wood
export const solid = {
	v: V(OFF + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=4) in vec4 aA; layout(location=5) in vec4 aB; layout(location=6) in vec4 aD; layout(location=7) in vec4 aC; layout(location=8) in vec2 aM; out vec3 P,N,L,S; out vec4 C; out vec2 M; flat out float R;
void main(){ vec4 p=vec4(aP,1.); P=vec3(dot(aA,p),dot(aB,p),dot(aD,p)); S=vec3(length(vec3(aA.x,aB.x,aD.x)),length(vec3(aA.y,aB.y,aD.y)),length(vec3(aA.z,aB.z,aD.z))); vec3 n=aN/S; N=normalize(vec3(dot(aA.xyz,n/S)*1.,dot(aB.xyz,n/S),dot(aD.xyz,n/S))*1.); L=aP; C=aC; M=aM; R=fract(aA.w*.137+aB.w*.271); gl_Position=uVP*vec4(P,1.); }`),
	f: F(LIGHT + `in vec3 P,N,L,S; in vec4 C; in vec2 M; flat in float R; uniform float uNight,uSnow;
void main(){ vec3 n=normalize(N), V=normalize(uEye-P), base=C.rgb, glow=vec3(0.); float rough=M.x, metal=M.y; int k=int(C.a+.5);
 if(k==1){ O=vec4(fogged(base*mix(.35,1.,uNight),P),1.); return; }
 if(k==2&&abs(n.z)<.5){ vec2 q=vec2(abs(n.x)>.5?P.y:P.x,P.z); vec2 cell=vec2(2.6,3.1), id=floor(q/cell), f=fract(q/cell); float w=step(.16,f.x)*step(f.x,.84)*step(.22,f.y)*step(f.y,.80), bar=step(.47,f.x)*step(f.x,.53); vec3 wall=mix(vec3(.10,.095,.09),vec3(.24,.19,.15),h21(vec2(R,3.)))*(.85+.3*vn(q*1.7)); if(L.z*S.z+S.z*.5<6.8){ w=step(.06,f.x)*step(f.x,.94)*step(f.y,.86); } float on=step(mix(.93,.52,uNight),h21(id+R*91.)); vec3 lampc=mix(vec3(1.,.62,.28),vec3(.62,.78,1.),step(.78,h21(id*1.7+R))); float far=smoothstep(140.,420.,length(P-uEye)); base=mix(wall*(1.-.25*step(.93,f.y)),vec3(.02,.025,.03),w); rough=mix(.85,.12,w); glow=lampc*w*(1.-bar*.7)*on*mix(.05,1.25,uNight)*(.45+.75*h21(id*3.1+R))*(.55+.45*smoothstep(.2,.8,f.y)); glow=mix(glow,lampc*.10*uNight,far*.4); }
 if(k==3){ float g=vn(vec2(P.x+P.y,P.z)*vec2(1.5,14.))*.5+vn(P.xy*vec2(9.,3.))*.5; base=mix(vec3(.10,.062,.036),vec3(.24,.165,.10),g)*(.8+.4*R); rough=.85; }
 if(uSnow>0.&&n.z>.6&&k!=2) base=mix(base,vec3(.8,.85,.92),uSnow*.9);
 vec3 c=lit(P,n,V,base,metal,rough,.9,shade(P,n))+glow; O=vec4(fogged(c,P),1.); }`),
	sf: F(`void main(){ O=vec4(1.); }`) };

export const water = {
	v: V(OFF + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; out vec3 P; out vec4 C; void main(){ P=aP; C=aC; gl_Position=uVP*vec4(aP,1.); }`), // C: along, across, how steep, edge
	f: F(LIGHT + `in vec3 P; in vec4 C; uniform float uLava,uSea; void main(){ vec3 V=normalize(uEye-P); float t=uFog.w; float d=length(uEye-P);
 if(uLava>.5){ vec2 q=vec2(C.x*.5-t*.35,C.y*2.2); float a=vn(q*vec2(.9,1.6)+vn(q*2.1+t*.1)*1.2), b=vn(q*vec2(2.6,3.4)+5.); float crust=smoothstep(.42,.66,a*.7+b*.35+pow(abs(C.y),6.)*.35); vec3 c=mix(vec3(7.5,1.7,.14)*(.55+a),vec3(.05,.025,.02),crust)+vec3(2.4,.30,.02)*smoothstep(.12,0.,abs(crust-.5)); O=vec4(fogged(c,P),1.); return; }
 vec2 u=uSea>.5?P.xy:vec2(C.x-t*mix(1.6,6.,C.z),C.y*4.); vec2 g=vec2(0.); float a=uSea>.5?.05:.10; for(int i=0;i<4;i++){ float f=(uSea>.5?.16:.55)*pow(2.1,float(i)); vec2 o=vec2(t*.5*(uSea>.5?1.:.25),-t*.31)*(1.+float(i)*.4); vec2 q=u*f+o+float(i)*7.; g+=a*vec2(vn(q+vec2(.1,0))-vn(q-vec2(.1,0)),vn(q+vec2(0,.1))-vn(q-vec2(0,.1)))*5./pow(1.25,float(i)); }
 vec3 n=normalize(vec3(-g*mix(1.,.25,smoothstep(80.,900.,d)),1.)); float s=shade(P,vec3(0,0,1)); float fr=.02+.98*pow(1.-max(dot(n,V),0.),5.); vec3 deep=uSea>.5?vec3(.008,.050,.062):vec3(.018,.050,.040); vec3 c=deep*(uSkyLow*.6+uSunCol*.25*s)+sky(reflect(-V,n))*fr; vec3 H=normalize(V+uSun); c+=uSunCol*pow(max(dot(n,H),0.),420.)*6.*s;
 float foam=clamp(smoothstep(.55,.85,vn(u*2.3)*.5+vn(u*6.)*.5+C.z*.75+C.w*.30)*(.25+C.z+C.w*.7),0.,1.); if(uSea>.5) foam=smoothstep(.62,.90,vn(P.xy*.35+t*.15)*.35+vn(P.xy*1.4-t*.3)*.25+C.w*(.55+.25*sin(t*1.1+P.x*.05+vn(P.xy*.2)*4.))); c=mix(c,(uSkyLow*.8+uSunCol*.6*s)*.8,foam); O=vec4(fogged(c,P),1.); }`) };

export const car = {
	v: V(OFF + `layout(location=0) in vec3 aP; layout(location=1) in float aM; layout(location=2) in vec3 aN; uniform mat4 uW,uPart; uniform vec4 uDent[12],uPush[12]; uniform int uDents; uniform float uBend; out vec3 P,N,L; out float B; flat out int M;
vec3 push(vec3 q,inout float bent,bool count){ vec3 o=vec3(0.); float eye=clamp((length(q-vec3(-30.,-36.,60.))-38.)/45.,0.,1.); for(int i=0;i<uDents;i++){ if(uPush[i].w<=0.) continue; vec3 d=q-uDent[i].xyz; float dep=length(uPush[i].xyz), R=max(uDent[i].w,1.); vec3 m=uPush[i].xyz/max(dep,.01); float h=-dot(d,m), r=length(d+m*h)/R, w=exp(-r*r*r)*eye, l=dep*1.75+14., t=clamp((h+l)/l,0.,1.), k=float(i);
 float n=.90+.10*sin(q.x*.13+q.y*.17+k)*sin(q.z*.19-q.y*.11)+.05*sin(q.x*.37-q.z*.29)*sin(q.y*.41+q.z*.23); o+=m*(dep*t*t*(3.-2.*t)+max(h,0.)*.82*clamp(dep/12.,0.,1.))*w*n; o.z+=dep*.30*sin(3.1416*t)*w*clamp((q.z-16.)/14.,0.,1.)*clamp(abs(m.x)*2.-1.,0.,1.); if(count) bent+=10.*uPush[i].w*exp(-dot(d,d)/(R*R))*eye; } return o; }
void main(){ M=int(aM+.5); vec3 p=(uPart*vec4(aP.xzy*(32767./8000.),1.)).xyz, n=normalize(mat3(uPart)*aN.xzy); B=0.; L=p;
 if(uDents>0&&uBend>.5){ vec3 q=p*100., A=normalize(abs(n.z)<.9?cross(n,vec3(0,0,1)):cross(n,vec3(1,0,0))), C=cross(n,A); float z; vec3 a=push(q,B,true), b=q+A*1.5+push(q+A*1.5,z,false), c=q+C*1.5+push(q+C*1.5,z,false); p=(q+a)/100.; vec3 k=cross(b-q-a,c-q-a); if(dot(k,k)>1e-6) n=normalize(k)*sign(dot(cross(A,C),n)+1e-6); B=clamp(B,0.,1.); }
 vec4 w=uW*vec4(p,1.); P=w.xyz; N=mat3(uW)*n; gl_Position=uVP*w; }`),
	f: F(LIGHT + `in vec3 P,N,L; in float B; flat in int M; uniform vec4 uCol[16],uMat[16]; uniform float uMud,uGhost,uWet,uGlassHurt,uBrake,uInside,uReverse; uniform vec4 uLost; uniform vec3 uSmash,uGhostCol; uniform int uIsGlass;
void main(){ vec3 n=normalize(N), V=normalize(uEye-P); if(dot(n,V)<0.) n=-n; vec3 base=uCol[M].rgb; float metal=uMat[M].x, rough=uMat[M].y, glow=uMat[M].z; float s=shade(P,n);
 if(uGhost>0.){ float e=pow(1.-max(dot(n,V),0.),2.2); if(M==15||h21(gl_FragCoord.xy)>uGhost*(.35+.65*e+.25)) discard; O=vec4(fogged(uGhostCol*(.25+1.3*e)*(uSkyLow+.25)*1.4,P),1.); return; }
 if(uIsGlass>0){ float side=L.x>-1.05&&L.x<.62&&abs(L.y)>.5?(L.y<0.?uSmash.x:uSmash.y):L.x<-1.05?uSmash.z:0.; if(side>.5&&fract(vn(L.yz*19.+L.x*7.)*7.)<.93) discard; float fr=.06+.94*pow(1.-max(dot(n,V),0.),5.); vec3 c=sky(reflect(-V,n))*fr; vec3 H=normalize(V+uSun); c+=uSunCol*pow(max(dot(n,H),0.),600.)*8.*s; float a=max(fr,uInside>.5?.03:.42), cr=0.;
  if(uGlassHurt>0.&&L.x>.1){ vec2 q=vec2(L.y,L.z)*15.; vec2 i=floor(q),f=fract(q); float d1=9.,d2=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=vec2(h21(i+g),h21(i+g+7.)); float d=length(g+o-f); if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d; } cr=.75*smoothstep(.045,.0,d2-d1)*step(length(vec2(L.y+.1,L.z-.62)),uGlassHurt*1.1+vn(q)*.3); }
  c+=cr*(uSkyLow*.8+uSunCol*.2); a=clamp(a+cr*.7,0.,1.); O=vec4(fogged(c,P),a); return; }
 bool paint=M==0||M==1||M==2||M==3; if(M==10){ float lost=L.y<0.?uLost.x:uLost.y; if(lost>.5&&L.x>1.){ base=vec3(.02); glow=0.; } else if(L.x>1.) glow*=uBeamCol[0].x>0.||uBeamCol[1].x>0.?1.:.10; } if(M==11){ float lost=L.y<0.?uLost.z:uLost.w; glow=lost>.5?0.:glow*(.35+2.6*uBrake); if(lost>.5) base=vec3(.03,.004,.004); }
 float mud=0.; if(uInside<.5&&(paint||M==6||M==4||M==5)){ float k=vn(L.xz*3.1+L.y)*.6+vn(L.xy*11.)*.4; mud=clamp(uMud*2.2-(L.z+.35)*.75,0.,1.); mud=smoothstep(.35,.75,mud*.8+k*.45*step(.01,uMud)); base=mix(base,vec3(.115,.078,.048),mud*.85); rough=mix(rough,.92,mud); metal*=1.-mud; }
 float bare=0.; if(paint&&B>.02){ float a=vn(vec2(L.x*35.,L.z*220.+L.y*190.))*.6+vn(L.xz*90.+L.y*100.)*.4; bare=smoothstep(.66,.74,a+B*.34-.05)*clamp(B*4.,0.,1.)*.9; base=mix(base,vec3(.42,.42,.44),bare); metal=mix(metal,.8,bare); rough=mix(rough,.5,bare); n=normalize(n+(vec3(vn(L.yz*34.),vn(L.xz*34.+9.),vn(L.xy*34.+5.))-.5)*B*.45); }
 vec3 c=lit(P,n,V,base,metal,rough,uInside>.5?.55:.9,s); if(paint){ float w=(1.-mud)*(1.-bare)*(M==1?.5:1.); vec3 R=reflect(-V,n), H=normalize(V+uSun); float fr=.04+.96*pow(1.-max(dot(n,V),0.),5.); float trees=smoothstep(.16,.02,R.z-.12*vn(R.xy*9.+P.xy*.12)); c=c*(1.-fr*w)+sky(R)*mix(1.,.28,trees)*fr*w; c+=uSunCol*pow(max(dot(n,H),0.),900.)*9.*s*w; }
 c+=base*glow; O=vec4(fogged(c,P),0.); }`),
	sf: F(`flat in int M; void main(){ O=vec4(1.); }`) };

export const puff = {
	v: V(OFF + `layout(location=0) in vec2 aP; layout(location=4) in vec4 aI; layout(location=5) in vec4 aC; layout(location=6) in vec4 aD; uniform vec3 uRight,uUp,uEye; out vec2 T; out vec4 C; out vec3 P; out float K; // place+size, colour, stretch+kind
void main(){ vec2 q=aP*2.-1.; T=q; C=aC; K=aD.w; vec3 a=uRight,b=uUp; float l=length(aD.xyz); if(l>0.){ b=aD.xyz/l; a=normalize(cross(b,uEye-aI.xyz)); P=aI.xyz+a*q.x*aI.w+b*q.y*l*.5; } else P=aI.xyz+(a*q.x+b*q.y)*aI.w; gl_Position=uVP*vec4(P,1.); }`),
	f: F(LIGHT + `in vec2 T; in vec4 C; in vec3 P; in float K; void main(){ float r=length(T), a=C.a; if(K<.5){ a*=smoothstep(1.,.1,r)*(.6+.5*vn(T*2.3+P.xy)); vec3 c=C.rgb*(mix(uSkyLow,uSkyTop,.5)*.95+uSunCol*.38*mix(.5,1.,shade(P,vec3(0,0,1)))); O=vec4(fogged(c,P),a); } else if(K<1.5){ O=vec4(C.rgb,a*smoothstep(1.,.2,r)); } else if(K<2.5){ a*=1.-abs(T.x); O=vec4(C.rgb*(uSkyLow*1.5+uSunCol*.20+.05),a); } else { if(abs(T.x)+abs(T.y)>1.) discard; O=vec4(fogged(C.rgb*(uSkyLow+uSunCol*.5),P),a); } if(O.a<.004) discard; }`) };

export const line = {
	v: V(OFF + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; out vec4 C; out float X; out vec3 Q; void main(){ C=aC; X=aP.w; Q=aP.xyz; gl_Position=uVP*vec4(aP.xyz,1.); }`), f: F(LIGHT + `in vec4 C; in float X; in vec3 Q; uniform float uGain,uSoft; void main(){ float a=C.a*smoothstep(1.,.75,abs(X)); vec3 c=C.rgb*uGain; if(uSoft>.5){ float t=fract(dot(Q.xy,vec2(.7,.71))*9.+abs(X)*.7); c*=mix(.62,1.25,smoothstep(0.,.2,t)*smoothstep(.75,.5,t))*(.75+.5*vn(Q.xy*17.)); c*=(uSunCol*max(uSun.z,.05)*shade(Q,vec3(0,0,1))+mix(uSkyLow,uSkyTop,.55)); a*=smoothstep(1.,.55,abs(X)); } O=vec4(fogged(c,Q),a); }`) };

export const skydome = {
	v: V(`layout(location=0) in vec2 aP; out vec2 T; void main(){ T=aP*2.-1.; gl_Position=vec4(T,.99999,1.); }`),
	f: F(LIGHT + `in vec2 T; uniform vec3 uRight,uUp,uFwd; uniform vec2 uLens; uniform float uCloud,uStars,uAurora; float fbm(vec2 p){ float a=0.,w=.5; for(int i=0;i<5;i++){ a+=w*vn(p); p=p*2.03+vec2(1.7,9.2); w*=.5; } return a; }
void main(){ vec3 d=normalize(uFwd+uRight*T.x*uLens.x+uUp*T.y*uLens.y); vec3 c=sky(vec3(d.xy,max(d.z,.0))); float s=max(dot(d,uSun),0.);
 if(uStars>0.&&d.z>0.){ vec2 q=d.xy/(1.+d.z)*140.; vec2 i=floor(q),f=fract(q)-.5; float h=h21(i); c+=uStars*step(.965,h)*smoothstep(.10+.12*fract(h*77.),0.,length(f-(vec2(fract(h*13.),fract(h*31.))-.5)*.6))*(.5+fract(h*191.))*smoothstep(0.,.2,d.z)*.8; }
 if(uAurora>0.&&d.z>.05){ float x=atan(d.y,d.x)*3.; float w=vn(vec2(x*1.4+uFog.w*.03,1.))*.35+.16; float b=smoothstep(w,w+.05,d.z)*exp(-(d.z-w)*5.5)*(.4+.6*vn(vec2(x*9.+uFog.w*.12,2.)))*(.5+.5*vn(vec2(x*31.,uFog.w*.2))); c+=mix(vec3(.05,1.,.45),vec3(.45,.12,.9),clamp((d.z-w)*2.6,0.,1.))*b*uAurora; }
 vec3 disc=uSunCol*(smoothstep(.99985,.99993,s)*18.+pow(s,1800.)*1.1); if(d.z>.015){ vec2 q=d.xy/(d.z+.12)*1.15+uFog.w*.004; float n=fbm(q), k=smoothstep(1.02-uCloud,1.35-uCloud,n+.28*fbm(q*2.7+4.)); float l=fbm(q+uSun.xy*.12); vec3 lit=mix(uSkyTop*.55+uSkyLow*.45,uSkyLow+uSunCol*.42,clamp((n-l)*3.+.55,0.,1.))*(uCloud>.75?.62:1.); lit+=uSunCol*pow(s,24.)*.35*(1.-k*.6); k*=smoothstep(.015,.16,d.z); c=mix(c,lit,k*.92); disc*=1.-k; } else disc=vec3(0.); c+=disc; c=mix(c,uFogCol+uSunCol*pow(s,6.)*.10,smoothstep(.13,-.01,d.z)*min(1.,uFog.x*420.+.35)); O=vec4(c,1.); }`) };

const FULL = V(`layout(location=0) in vec2 aP; out vec2 T; void main(){ T=aP; gl_Position=vec4(aP*2.-1.,0.,1.); }`);
export const down = { v: FULL, f: F(`in vec2 T; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst; void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i+=2) for(int j=-1;j<=1;j+=2) c+=min(texture(uTex,T+vec2(i,j)*uPx).rgb,vec3(40.)); c*=.25; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.6,l); } O=vec4(c,1.); }`) };
export const up = { v: FULL, f: F(`in vec2 T; uniform sampler2D uTex; uniform vec2 uPx; void main(){ vec3 c=texture(uTex,T).rgb*4.; for(int i=-1;i<=1;i+=2) for(int j=-1;j<=1;j+=2) c+=texture(uTex,T+vec2(i,j)*uPx).rgb*2.; c+=(texture(uTex,T+vec2(uPx.x*2.,0)).rgb+texture(uTex,T-vec2(uPx.x*2.,0)).rgb+texture(uTex,T+vec2(0,uPx.y*2.)).rgb+texture(uTex,T-vec2(0,uPx.y*2.)).rgb); O=vec4(c/16.,1.); }`) };
export const post = { v: FULL, f: F(`in vec2 T; uniform sampler2D uTex,uBloom,uDepth; uniform float uExp,uClock,uFade,uBlur; uniform mat4 uBack,uPrev; vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec4 c0=texture(uTex,T); vec3 c=c0.rgb; if(uBlur>0.&&c0.a>.5){ float z=texture(uDepth,T).r; vec4 w=uBack*vec4(T*2.-1.,z*2.-1.,1.); w/=w.w; vec4 p=uPrev*w; vec2 v=(T-(p.xy/p.w*.5+.5))*uBlur; float l=length(v); if(l>.0006&&p.w>0.){ v*=min(1.,.045/l); vec3 a=c; float k=1.; for(int i=1;i<7;i++){ vec4 q=texture(uTex,T-v*(float(i)/6.-.35)); a+=q.rgb*q.a; k+=q.a; } c=a/k; } }
 c+=texture(uBloom,T).rgb*.16; vec2 q=T-.5; c*=1.-dot(q,q)*.55; c=aces(c*uExp*.82); c=pow(c,vec3(1./2.2)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.10); c+=(fract(sin(dot(gl_FragCoord.xy+uClock,vec2(12.9898,78.233)))*43758.5453)-.5)*.014; O=vec4(c*uFade,1.); }`) };
