/** Browser fallback uses Bing, avoiding Google Maps app redirects on non-GMS phones. */
export function browserMapsLink(address:string,directions=false){
 const value=address.trim();
 if(!value)throw new Error("Enter a place name or address first.");
 const parts=/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/.exec(value);
 const coordinates=parts&&Math.abs(Number(parts[1]))<=90&&Math.abs(Number(parts[2]))<=180?[Number(parts[1]),Number(parts[2])]:null;
 const url=new URL('https://www.bing.com/maps/default.aspx');
 if(directions){url.searchParams.set('rtp',coordinates?`~pos.${coordinates[0]}_${coordinates[1]}`:`~adr.${value}`);url.searchParams.set('mode','D');}
 else if(coordinates){url.searchParams.set('cp',coordinates.join('~'));url.searchParams.set('lvl','16');url.searchParams.set('sp',`point.${coordinates[0]}_${coordinates[1]}_Location`);}
 else url.searchParams.set('where1',value);
 return url.href;
}
