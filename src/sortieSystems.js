const costs = {rifle:8,bazooka:3,saber:10,hammer:4,funnels:3};
const labels = {chest:'胸舱装甲',wrist:'持械腕',drive:'推进组件',shell:'外装甲'};
const damage = {chest:24,wrist:14,drive:16,shell:12};

export class SortieSystems {
  constructor(loadout) {
    this.shieldAvailable = loadout === 'close';
    this.bazookaReserve = loadout === 'remote' ? 4 : 0;
    this.fuel = 100;
    this.energy = 100;
    this.hull = 100;
    this.drive = 100;
    this.wrist = 100;
    this.reactor = 100;
    this.shieldFraction = 0;
    this.shieldRequested = false;
    this.shieldTripped = false;
    this.hitSerial = 0;
    this.blocks = 0;
    this.lastHit = '';
  }
  get defeated() { return this.hull <= 0; }
  get shieldActive() { return this.shieldRequested && this.shieldFraction >= .70; }
  get driveFactor() { return this.defeated ? 0 : .35 + .65*this.drive/100; }
  get wristFactor() { return this.defeated ? 0 : .40 + .60*this.wrist/100; }
  tick(dt, wantsShield) {
    if (!wantsShield) this.shieldTripped=false;
    if (this.energy<=.01) this.shieldTripped=true;
    this.shieldRequested = !!wantsShield && this.shieldAvailable && !this.shieldTripped && !this.defeated;
    const rate = this.shieldRequested ? -6 : this.defeated ? 0 : 3.5*(.3+.7*this.reactor/100);
    this.energy=Math.min(100,Math.max(0,this.energy+dt*rate));
    if (this.shieldRequested && this.energy===0) {
      this.shieldRequested=false;
      this.shieldTripped=true;
    }
    this.shieldFraction=Math.min(1,Math.max(0,this.shieldFraction + dt*(this.shieldRequested?1.6:-2.4)));
  }
  // Debit actual nozzle impulse, including attitude correction and braking.
  thrustFactor(ports, mass, dt, boosted) {
    let load=0;
    for (const port of ports) load+=port.force;
    const impulse=load/mass*dt*this.driveFactor;
    const cost=impulse*.105;
    const delivered=cost>0?Math.min(1,this.fuel/cost):1;
    this.fuel=Math.max(0,this.fuel-cost*delivered);
    if (boosted) this.energy=Math.max(0,this.energy-impulse*delivered*.28);
    return delivered*this.driveFactor;
  }
  weaponCost(id,units=1) { return costs[id]*(id==='funnels'?units:1); }
  weaponBlock(id,units=1) {
    if (this.defeated) return '机体失去战力';
    if (this.energy+1e-8<this.weaponCost(id,units)) return '反应炉能量不足';
    return '';
  }
  spendShot(id,units=1) { this.energy=Math.max(0,this.energy-this.weaponCost(id,units)); }
  receive(part, shieldContact=false) {
    if (this.defeated) return false;
    this.hitSerial++;
    if (shieldContact && this.shieldActive && this.energy>=8) {
      this.energy-=8;
      this.blocks++;
      this.lastHit='左臂盾牌拦截';
      return true;
    }
    this.hull=Math.max(0,this.hull-damage[part]);
    if (part==='drive') this.drive=Math.max(0,this.drive-35);
    if (part==='wrist') this.wrist=Math.max(0,this.wrist-35);
    if (part==='chest') this.reactor=Math.max(0,this.reactor-25);
    this.lastHit=(shieldContact?'盾牌失稳 · ':'')+labels[part]+'受损';
    if (this.defeated) this.shieldRequested=false;
    return false;
  }
  snapshot() {
    return {fuel:this.fuel,energy:this.energy,hull:this.hull,drive:this.drive,wrist:this.wrist,reactor:this.reactor,bazookaReserve:this.bazookaReserve,
      shieldActive:this.shieldActive,shieldAvailable:this.shieldAvailable,shieldFraction:this.shieldFraction,
      hitSerial:this.hitSerial,lastHit:this.lastHit,blocks:this.blocks,defeated:this.defeated,
      weaponsOnline:!this.defeated && this.energy>=3};
  }
}
