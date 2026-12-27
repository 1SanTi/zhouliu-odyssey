const distance = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
const steps = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];

// A* on a local grid. Check the entire edge, including diagonals across thin
// railings. An interaction spot can be reached even if its centre is solid.
export function findRoute(start, target, terrain, radius, arrived) {
  const spacing = .75;
  const stride = 2*Math.ceil(radius/spacing)+1;
  const open = [], best = new Map();
  function enqueue(node) {
    const rank = node.cost + distance(node,target);
    node.rank = rank;
    let lo = 0, hi = open.length;
    while (lo<hi) {
      const mid = (lo+hi)>>>1;
      if (open[mid].rank>rank) lo=mid+1;
      else hi=mid;
    }
    open.splice(lo,0,node);
    best.set(node.id,node);
  }
  enqueue({x:start.x,z:start.z,id:0,cost:0});
  while (open.length) {
    const node = open.pop();
    if (best.get(node.id)!==node) continue;
    if (arrived(node,target)) {
      // Remove unnecessary bends but leave room to steer around corners.
      const path = [];
      let end = node;
      while (end.parent) {
        path.push({x:end.x,z:end.z});
        let prior = end.parent;
        while (prior.parent && terrain.canWalk(prior.parent,end,.11)) prior = prior.parent;
        end = prior;
      }
      return path.reverse();
    }
    for (const [i,j] of steps) {
      const id = node.id + i + j*stride;
      const cost = node.cost + (i && j ? Math.SQRT2 : 1)*spacing;
      if (best.has(id) && best.get(id).cost <= cost+1e-6) continue;
      const x = node.x+i*spacing, z = node.z+j*spacing;
      if (x*x+z*z > radius*radius) continue;
      const next = {x,z,id,cost,parent:node};
      if (!terrain.canWalk(node,next)) continue;
      // Prefer routes with elbow room, especially around archways and steps.
      if (terrain.blocked(x,z,.55)) next.cost += .55;
      if (!best.has(id) || next.cost<best.get(id).cost) enqueue(next);
    }
  }
  return null;
}

export function createNavigation({terrain,plan,activities}) {
  let target=null, path=[], anchor=null;
  function select(item) {
    target=item;
    path=[];
    anchor=null;
  }
  function arrived(p,item) {
    if (!item.id) return distance(p,item)<1.4;
    return distance(p,item)<3 && activities.nearby(p)?.id===item.id;
  }
  function update(p) {
    if (!target) return null;
    if (arrived({x:p.x,z:p.z},target)) {
      select(null);
      return null;
    }
    while (path.length>1 && distance(p,path[0])<1.15 && terrain.canWalk(p,path[1])) {
      anchor=path.shift();
    }
    if (!path.length || !terrain.canWalk(p,path[0]) ||
        distance(p,anchor)+distance(p,path[0]) > distance(anchor,path[0])+1.2) {
      anchor={x:p.x,z:p.z};
      path=findRoute(anchor,target,terrain,plan.radius,arrived);
      if (!path?.length) {
        select(null);
        return {unreachable:true};
      }
    }
    let remaining=distance(p,path[0]);
    for (let i=1;i<path.length;i++) remaining+=distance(path[i-1],path[i]);
    const heading=Math.atan2(path[0].x-p.x,p.z-path[0].z)+p.yaw;
    return {heading,remaining,path:[p,...path]};
  }
  return {select,update,get target(){return target;}};
}
