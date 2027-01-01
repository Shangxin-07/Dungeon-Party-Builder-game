// Absent keys keep the original save usable. A new guild never delegates
// spending or permanent decisions without the player enabling a policy.
export const stopDefaults={
  pay:false,leave:true,personal:false,offers:false,training:true,
  birthdays:false,council:false,workshops:false,returns:true
};
export const policyDefaults={grantLeave:false,raisePay:false,raiseShares:false,train:false};
export type Administration=Partial<typeof stopDefaults & typeof policyDefaults>;

// The quiet preset changes just these four switches. Spending, training
// and the other stop categories remain under the player's control.
export const quietMonths:Administration={training:false,leave:false,returns:false,grantLeave:true};

export function validAdministration(value:unknown):value is Administration{
  return !!value&&typeof value==="object"&&!Array.isArray(value)&&
    Object.entries(value).every(([k,v])=>typeof v==="boolean"&&
      (Object.hasOwn(stopDefaults,k)||Object.hasOwn(policyDefaults,k)));
}
