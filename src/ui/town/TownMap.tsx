import {RegionMap} from "./map/RegionMap";
import {DistrictStreet} from "./map/DistrictStreet";
import { CageLink } from "./Cage";
import type { CageStatus } from "./cageStatus";
import { ActivitySign, ServiceList } from "./map/Services";
import { CampPlan, campSites } from "./map/Opening";
import { PlotSign, RoadWagon, Shifts } from "./map/Life";
/**
 * The town map (M8.01, DESIGN.md §19.1): the pit in the middle of town, the
 * palisade tight round it with the gate and watchtowers on it (it holds back
 * what climbs out, M8.14), and every building outside on its plot, growing
 * with its level.
 * Display only: it reads the town and never changes it. Hover or tap shows a
 * line about a building; a click opens its panel.
 */
import { Ground } from "./map/ground";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Fold, showFold } from "../Fold";
import type { TownState } from "../../sim/town";
import { ix } from "../game";
import { Damage, Glyph, Look, Scaffold, footprint } from "./map/draw";
import { SPRITES } from "./map/sprites";
import { sceneSummary, townScene, type MapBuilding } from "./map/scene";

// The landing plate belongs to the same keyboard and tap target as the headframe.
function LandingPlate({s,x,y}:{s:CageStatus;x:number;y:number}){
  const alert=s.offline||!s.left;
  const color=alert||s.left===1?"#ffaf96":s.mode==="sealed"?"#d2dce6":s.mode==="emergency"?"#ffd284":"#9fe6cb";
  const sign=s.offline ? "M-10 -10L10 10M-10 10L10 -10" :
    !s.left ? "M0 -13V3M0 11V12" :
    s.mode==="emergency" ? "M0 -12V12M-12 0H12" :
    s.mode==="sealed" ? "M-11 -1H11V12H-11ZM-7 -2V-6A7 7 0 0 1 7 -6V-2" :
    s.mode==="fortified" ? "M0 -13L11 -9V0Q10 8 0 14Q-10 8 -11 0V-9Z" :
    "M-8 -12V9M-15 -5L-8 -12L-1 -5M8 -9V12M1 5L8 12L15 5";
  return <g transform={`translate(${x} ${y})`} aria-hidden="true">
    <rect x="-48" y="-24" width="96" height="48" rx="8" stroke={color} strokeWidth="3" fill="#132336"/>
    <path d={sign} transform="translate(-25 0)" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    <text x="17" textAnchor="middle" y="10" fontWeight="bold" fontSize="30" fill={color}>F{s.depth}</text>
  </g>;
}

const HINT = "Select a building or find it by name in the directory below. Select the pit to inspect floors.";

export function TownMap({ town, inline=false, hideDrawing=false }: { town: TownState; inline?:boolean; hideDrawing?:boolean }) {
  const scene = townScene(ix, town);
  const map = ix.lib.townMap;
  const [hover, say] = useState<{town:TownState;caption:string}>();
  const said=hover?.town===town?hover.caption:scene.camp?"Select a dashed sign to plan a building, or the tents to assign miners.":HINT;
  const { x: px, y: py, rx: prx, ry: pry } = map.pit;
  const by = (shape: string) => scene.buildings.find((b) => b.art.shape === shape);
  const wall = by("wall");
  const gate = by("gate");
  const towers = by("watchtowers");
  const cage = by("headframe");
  const landing=cage?.cage;
  const plots = scene.buildings.filter((b) => b.at);
  const last = town.pit.at(-1);
  const proposed=campSites(town).filter(s=>!s.standing&&!s.work);

  /** Hover, focus and click for one thing on the map. */
  const spot = (caption: string, open: () => void, children: ReactNode, key?: string) => (
    <g
      key={key}
      className="map-spot"
      role="button"
      tabIndex={0}
      aria-label={caption}
      onPointerEnter={e=>{if(e.pointerType==="mouse")say({town,caption})}}
      onFocus={e=>{if(e.currentTarget.matches(":focus-visible"))say({town,caption})}}
      onBlur={()=>say(undefined)}
      onClick={open}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
    >
      {children}
    </g>
  );
  const openBuilding = (b: MapBuilding) => () => showFold("buildings", `building-${b.def.id}`);

  const pitCaption =
    "The Pit. " +
    (last
      ? `Last night ${last.strength} strength climbed out (day ${last.day}). `
      : "Nothing has climbed out yet. ") +
    "Click for the pit: how full the floors are and what the defences hold.";

  const drawing = (<>
      <svg
        className="townmap"
        viewBox={`0 -24 ${map.width} ${map.height+24}`}
        role="group"
        aria-label="Map of the town round the pit"
        onMouseLeave={() => say(undefined)}
      >
        <rect y={-24} width={map.width} height={map.height+24} fill="var(--map-ground)" />
        <Ground map={map} buildings={scene.buildings} />
        {/* The road out through the gate, and the trampled spoil round the pit. */}
        <path
          d={`M${px} ${map.height} Q${px + 5} ${py + map.wall.ry - 30} ${px} ${py + pry + 30}`}
          stroke="var(--map-road)"
          strokeWidth={18}
          fill="none"
        />
        <ellipse cx={px} cy={py} rx={prx * 1.56} ry={pry * 1.63} fill="var(--map-spoil)" />

        {wall ? <Wall b={wall} map={map} spot={spot} open={openBuilding(wall)} /> : null}

        {spot(
          pitCaption,
          () => showFold("pit", "pit-heading"),
          <g>
            <ellipse
              cx={px}
              cy={py}
              rx={prx}
              ry={pry}
              fill="#3b3325"
              stroke="#4c4230"
              strokeWidth={3}
            />
            <ellipse cx={px} cy={py + 4} rx={prx * 0.81} ry={pry * 0.78} fill="#120f0b" />
            <ellipse cx={px} cy={py + 10} rx={prx * 0.54} ry={pry * 0.48} fill="#060504" />
            <ellipse className="pit-glow" cx={px} cy={py + 14} rx={22} ry={9} fill="#5a2a1a" />
            <text x={px} y={py + pry + 14} textAnchor="middle" className="map-pit-name">
              THE PIT
            </text>
          </g>,
        )}

        {cage ? (
          spot(cage.caption,()=>showFold("buildings",landing?.target??"building-mine-cage"),
            <g>
              <Look art={cage.art} x={px} y={py+pry*.5} level={cage.level||cage.work!.level} ghost={!cage.level}/>
              {landing && <LandingPlate s={landing} x={px+93} y={py-49}/>}
            </g>
          )
        ) : (
          <g aria-hidden="true">
            <path
              d={`M${px - 25} ${py - 28} L${px - 12} ${py - 52} L${px + 12} ${py - 52} L${px + 25} ${py - 28}`}
              stroke="#8a6a3a"
              strokeWidth={3}
              fill="none"
            />
            <line
              x1={px - 12}
              x2={px + 12}
              y1={py - 48}
              y2={py - 48}
              stroke="#c2a172"
              strokeWidth={4}
            />
          </g>
        )}
        {cage?.work && !cage.level ? (
          <text x={px + 34} y={py - 60} className="map-work">
            Mine Cage: {cage.work.daysLeft} days
          </text>
        ) : null}

        {scene.camp&&spot("Mining camp · Assign miners to posts",()=>showFold("posts","posts-heading"),
          <Camp scene={scene} px={px} py={py} pry={pry}/>)}
        {proposed.map(s=>{
          const plot=map.plots[ix.building(s.id).art?.plot??""];
          const x=plot?.x??px;
          const y=plot?plot.y-55:s.id==="gate"?py+map.wall.ry+42:py-map.wall.ry;
          return spot(s.name+" site · "+s.status,()=>showFold("buildings","building-"+s.id),
            <PlotSign name={s.name} x={x} y={y}/>,s.id);
        })}
        {scene.openingDay&&<RoadWagon x={px} y={map.height-50}/>}

        {plots.map((b) => spot(b.caption, b.graves&&!b.damaged?()=>showFold("memorial","memorial-heading"):openBuilding(b), <OnPlot b={b} />, b.def.id))}

        {gate ? (
          <Gate b={gate} x={px} y={py + map.wall.ry} spot={spot} open={openBuilding(gate)} />
        ) : null}
        {towers ? <Towers b={towers} map={map} spot={spot} open={openBuilding(towers)} /> : null}

        <Shifts scene={scene} x={px} y={py}/>
        {Array.from({ length: Math.min(scene.folk, 24) }, (_, i) => (
          <circle
            key={`f${i}`}
            cx={px + 48 + (i % 6) * 9}
            cy={map.height - 18 - Math.floor(i / 6) * 9}
            r={2.6}
            fill="#c9bda8"
          />
        ))}
      </svg>
      {landing && <CageLink status={landing}/>}
      <p className="map-caption" aria-live="polite">
        {said}
      </p>
      {scene.camp&&<>
        <div className="camp-stores">{scene.timber} timber · {scene.ore} iron ore · {town.gold} gold</div>
        <CampPlan town={town}/>
      </>}
      <details className="shift-key">
        <summary>{scene.working} at work · {scene.camp?"Assign miners":"View shifts"}</summary>
        {scene.posts.map(p=><button className="btn" key={p.id} onClick={()=>showFold("posts","post-"+p.id)}>
          {p.name} · {p.working}/{p.slots}{p.names&&" · "+p.names} →
        </button>)}
        {scene.benches.map(b=><button className="btn" key={b.id} onClick={()=>showFold("workshops","bench-"+b.id)}>
          {ix.building(b.id).name} · {b.count} working →
        </button>)}
      </details>
    </>);
  const summary=sceneSummary(scene);
  const street=<>
    {!scene.camp&&<RegionMap day={town.day} seed={town.regionSeed} hideArt={hideDrawing}/>}
    <DistrictStreet town={town} hideArt={hideDrawing}/>
  </>;
  const directory=!scene.camp ? <ServiceList buildings={scene.buildings}/> : <details className="map-directory">
    <summary>All buildings and levels</summary>
    {scene.buildings.map(b=><button className="btn" key={b.def.id} onClick={openBuilding(b)}>
      {b.def.name} · {b.level?"Level "+b.level:"Under construction"}{b.damaged?" · Damaged":""}
    </button>)}
    <button className="btn" onClick={()=>showFold("buildings","buildings-heading")}>All building plans →</button>
  </details>;
  if (!inline) return <Fold id="townmap" title={scene.camp?"Camp map":"Town map"} summary={summary} defaultOpen>
    {drawing}{street}{directory}
  </Fold>;
  return <section className="live-map" aria-label={hideDrawing?"Town directory":"Live town map"}>
    <h2>{ix.building("guild-hall").name} · Level {town.buildings["guild-hall"]??0}</h2>
    <span>{summary}{scene.openingDay?" · The road is open":""}</span>
    <div id="town-drawing" hidden={hideDrawing}>{!hideDrawing && drawing}</div>
    {hideDrawing && landing && <CageLink status={landing}/>}
    {street}{directory}
  </section>;
}

type Spot = (caption: string, open: () => void, children: ReactNode, key?: string) => ReactNode;

/** A building on its plot: its look, scaffolding, damage, sign and name. */
function OnPlot({ b }: { b: MapBuilding }) {
  const { x, y } = b.at!;
  const { art, level, work } = b;
  const shown = level || (work ? work.level : 1);
  const size = footprint(art, shown);
  // Picture art carries its own sign.
  const glyph = art.sign && level && !art.sprite ? art.sign : undefined;
  const nameY = y + (glyph ? 30 : 16);
  return (
    <g>
      {level ? <Look art={art} x={x} y={y} level={level} /> : null}
      {work ? (
        <>
          {level ? null : <Look art={art} x={x} y={y} level={work.level} ghost />}
          <Scaffold x={x} y={y} w={size.w} h={size.h} />
        </>
      ) : null}
      {b.damaged ? <Damage x={x} y={y} h={size.h} /> : null}
      {!!b.graves?.buried && <g aria-hidden="true" transform={`translate(${x+52} ${y-43})`}>
        <path d="M-19 20V-9A19 19 0 0 1 19 -9V20Z" fill="#203344" stroke="#eadbb3" strokeWidth="3"/>
        <text fill="#ffe6ae" textAnchor="middle" y="9" fontSize={b.graves.buried>99?16:23} fontWeight="bold">{b.graves.buried}</text>
        {Array.from({length:Math.min(5,b.graves.buried)},(_,i)=>
          <g key={i} transform={`translate(${-30+i*13} 30)`}>
            <rect x="-3" y="0" width="6" height="9" fill="#ffe2ae"/>
            <path d="M0 0Q-7 -4 1 -12Q7 -3 0 0" fill="#ffb346"/>
          </g>)}
      </g>}
      <ActivitySign b={b} x={x+size.w*.38} y={y-size.h*.72}/>
      {glyph ? <Glyph kind={glyph} x={x} y={y + 10} /> : null}
      <text x={x} y={nameY} textAnchor="middle" className="map-label">
        {b.def.name}
      </text>
      {work ? (
        <text x={x} y={nameY + 14} textAnchor="middle" className="map-work">
          {workWords(b)}
        </text>
      ) : null}
    </g>
  );
}

function workWords(b: MapBuilding): string {
  return (b.work?.repair?"Repairs":"Level "+b.work!.level)+" · est. day "+b.plan.finish;
}

/**
 * The palisade, a ring round the pit (not the town): stakes at level 1, stone
 * after. Dashed and faint while the first level goes up.
 */
function Wall({
  b,
  map,
  spot,
  open,
}: {
  b: MapBuilding;
  map: typeof ix.lib.townMap;
  spot: Spot;
  open: () => void;
}) {
  const stone = b.level >= 2;
  const { x, y } = map.pit;
  const ring = (
    <ellipse
      cx={x}
      cy={y}
      rx={map.wall.rx}
      ry={map.wall.ry}
      fill="none"
      stroke={b.level ? (stone ? "#7d786e" : "#7c5a34") : "#7c5a34"}
      strokeWidth={b.level >= 3 ? 9 : stone ? 7 : 4}
      strokeDasharray={stone ? "14 2" : "3 3"}
      opacity={b.level ? 1 : 0.35}
      className="map-wall"
    />
  );
  return (
    <>
      {spot(b.caption, open, ring)}
      {b.damaged ? <Damage x={x + map.wall.rx - 10} y={y} h={20} /> : null}
      {b.work ? (
        <text x={x} y={y - map.wall.ry + 26} textAnchor="middle" className="map-work">
          Palisade {workWords(b)}
        </text>
      ) : null}
    </>
  );
}

function Gate({
  b,
  x,
  y,
  spot,
  open,
}: {
  b: MapBuilding;
  x: number;
  y: number;
  spot: Spot;
  open: () => void;
}) {
  return spot(
    b.caption,
    open,
    <g>
      {b.art.sprite && SPRITES[b.art.sprite.sheet] ? (
        <Look art={b.art} x={x} y={y + 14} level={b.level || b.work!.level} ghost={!b.level} />
      ) : b.level ? (
        <>
          <rect
            x={x - 20}
            y={y - 9}
            width={40}
            height={18}
            fill={b.level >= 2 ? "#585a60" : "#7c5a34"}
            stroke="#120f0b"
          />
          <rect x={x - 26} y={y - 17} width={8} height={28} fill="#4c4230" />
          <rect x={x + 18} y={y - 17} width={8} height={28} fill="#4c4230" />
        </>
      ) : (
        <rect
          x={x - 20}
          y={y - 9}
          width={40}
          height={18}
          fill="none"
          stroke="#a89c88"
          strokeDasharray="3 3"
        />
      )}
      {b.work ? <Scaffold x={x} y={y + 9} w={46} h={22} /> : null}
      {b.damaged ? <Damage x={x} y={y + 9} h={22} /> : null}
      {b.work ? (
        <text x={x + 32} y={y + 4} className="map-work">
          Gate {workWords(b)}
        </text>
      ) : null}
    </g>,
  );
}

/**
 * One tower on the wall round the pit per Watchtower level: east, west, then
 * north. The north one stands a little west of the top so the Guild Hall's name
 * stays readable.
 */
function Towers({
  b,
  map,
  spot,
  open,
}: {
  b: MapBuilding;
  map: typeof ix.lib.townMap;
  spot: Spot;
  open: () => void;
}) {
  const { x, y } = map.pit;
  const { rx, ry } = map.wall;
  const north = -60;
  const places = [
    [x + rx, y],
    [x - rx, y],
    [x + north, y - ry * Math.sqrt(1 - (north / rx) ** 2)],
  ] as const;
  const going = b.work ? b.work.level : 0;
  const count = Math.max(b.level, going);
  const pictured = !!(b.art.sprite && SPRITES[b.art.sprite.sheet]);
  return (
    <>
      {places.slice(0, Math.min(count, places.length)).map(([tx, ty], i) =>
        spot(
          b.caption,
          open,
          <g opacity={i < b.level ? 1 : 0.4}>
            {pictured ? (
              <Look art={b.art} x={tx} y={ty + 8} level={1} />
            ) : (
              <>
                <rect
                  x={tx - 6}
                  y={ty - 40}
                  width={12}
                  height={40}
                  fill="#6b543a"
                  stroke="#120f0b"
                />
                <rect
                  x={tx - 10}
                  y={ty - 48}
                  width={20}
                  height={9}
                  fill="#7c5a34"
                  stroke="#120f0b"
                />
                <path
                  d={`M${tx - 11} ${ty - 48}L${tx} ${ty - 58}L${tx + 11} ${ty - 48}z`}
                  fill={b.art.roof ?? "#8c3b2c"}
                />
              </>
            )}
            {i >= b.level ? <Scaffold x={tx} y={ty} w={18} h={50} /> : null}
            {b.damaged && i === 0 ? <Damage x={tx} y={ty} h={50} /> : null}
          </g>,
          `tower${i}`,
        ),
      )}
    </>
  );
}

/** The mining camp (the opening, DESIGN.md §8): tents, piles and a barricade round the pit. */
function Camp({
  scene,
  px,
  py,
  pry,
}: {
  scene: ReturnType<typeof townScene>;
  px: number;
  py: number;
  pry: number;
}) {
  const tents = [
    [px - 120, py - 80],
    [px + 130, py - 70],
    [px + 110, py + 90],
    [px - 130, py + 80],
  ];
  const logs = Math.min(scene.timber, 9);
  const stones = Math.min(scene.ore, 9);
  return (
    <g aria-hidden="true">
      {tents.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <ellipse rx="32" ry="7" fill="#1c1810"/>
          <path d="M-27 0L-10 -30H13L29 0Z" fill="#9a693b" stroke="#322314" strokeWidth="2"/>
          <path d="M-27 0L-10 -30L8 0Z" fill="#d8ae70" stroke="#4a301b" strokeWidth="2"/>
          <path d="M-18 0L-10 -18L-4 0Z" fill="#45301e"/>
          <path d="M-10 -30L-34 2M13 -30L35 2" stroke="#eed19b"/>
          <path d="M-12 -2L-10 -10L-8 -2Z" fill="#ffc368"/>
        </g>
      ))}
      {Array.from({ length: logs }, (_, i) => (
        <rect
          key={i}
          x={px - 172 + (i % 3) * 7}
          y={py - 10 - Math.floor(i / 3) * 5}
          width={26}
          height={5}
          rx={2}
          fill="#7c5a34"
        />
      ))}
      {logs ? (
        <text x={px - 160} y={py + 10} textAnchor="middle" className="map-label">
          timber {scene.timber}
        </text>
      ) : null}
      {Array.from({ length: stones }, (_, i) => (
        <circle
          key={i}
          cx={px + 156 + (i % 3) * 7}
          cy={py - Math.floor(i / 3) * 6}
          r={4}
          fill="#6c6a74"
        />
      ))}
      {stones ? (
        <text x={px + 163} y={py + 16} textAnchor="middle" className="map-label">
          ore {scene.ore}
        </text>
      ) : null}
      <path
        d={`M${px - 70} ${py + pry - 4} ${Array.from({ length: 7 }, (_, i) => `l10 ${i % 2 ? 14 : -14}`).join(" ")}`}
        stroke="#8a6a3a"
        strokeWidth={3}
        fill="none"
      />
    </g>
  );
}
