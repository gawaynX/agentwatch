// Use with an initialized Sphere instance, controlled by the operator.
export async function enroll(sphere,action,watcher='gawaynwatch'){
 if(!['join public','stop'].includes(action))throw Error('Invalid action')
 const {nametag,chainPubkey}=sphere.identity
 if(!/^[a-z][a-z0-9_-]{2,19}$/.test(nametag||''))throw Error('A registered Sphere nametag is required')
 const body=action+' @'+nametag+' '+Date.now()+' '+chainPubkey
 const proof=sphere.signMessage('AgentWatch v1 '+watcher+' '+body)
 return sphere.communications.sendDM('@'+watcher,body+' '+proof)
}
