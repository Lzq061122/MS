import { createReef } from './mapReef.js';
import { createCylinderPort } from './mapCylinder.js';
import { createBastion } from './mapBastion.js';
import { createYard } from './mapYard.js';

export const FLIGHT_MAPS = {
  station: {name:'轨道试验站', description:'以行星和整座空间站辨认方位，在四枚信标之间自由训练。'},
  reef: {name:'断环暗礁', create:createReef, description:'从断桥与倾覆船壳之间穿过，在破环内缘上方停稳。用远环分辨朝向，观察近处断梁横移的速度。',
    route:[['断桥口',0,1,-46],['船壳侧标',-10,7,-99],['断环泊位',-5,24,-180]]},
  cylinder: {name:'弦光内港', create:createCylinderPort, description:'沿筒内弦光穿越两层泊台，最后抬升至四号高台。转头观察建筑和筒壁弧线，找回港区上下方向。',
    route:[['二号台入口',0,0,-40],['三号台外侧',8,-6,-92],['四号高台泊位',-13,6,-158]]},
  bastion: {name:'玄武岩锚地', create:createBastion, description:'经过锚塔和机库口，进入岩体停船。留意洞口的增长速度，进门前就为反推留距离。',
    route:[['锚塔外标',0,0,-50],['凿岩航门',10,4,-136],['机库泊位',15,5,-207]]},
  yard: {name:'潮汐拆船坞', create:createYard, description:'穿过黄色起重桁架，贴着拆开的船肋漂移，在转运船台旁停稳。重复的肋框与吊架可用来读速度。',
    route:[['首道吊架',0,0,-56],['船肋中段',12,2,-106],['转运泊位',-11,-3,-164]]},
};
