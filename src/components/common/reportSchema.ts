// Explicitly known display-only renames. This journal stored millimetres from
// its first release; keep old local evidence addressable without flattening
// genuinely different units or experimental conditions.
export function stableReportHeaders(lab:string,headers:string[]):string[] {
  if(lab==='capacitor'&&headers?.[0]==='d, мм'&&headers[1]==='1/d, мм⁻¹'){
    return headers.map((h,i)=>i===1?'1/d':h);
  }
  return headers;
}
