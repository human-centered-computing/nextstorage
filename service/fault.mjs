export class Fault extends Error {
  constructor(status, code) { super(code); this.status=status; this.code=code; }
}
export const requireThat=(condition,status,code)=>{if(!condition) throw new Fault(status,code);};
