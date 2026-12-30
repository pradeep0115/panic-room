// Live WebGL2 PBR 3D Cinematic Chamber Showcase behind the Main Menu.
// Renders an atmospheric Panic Room corridor with volumetric light shafts, sweeping lasers,
// swirling dimensional portal, the player's equipped 3D Survivor + Beam, and a lurking Cyber-Stalker.
import { useEffect, useRef } from 'react';
import { Batch, FLOATS, MAT, rgb } from '../../game/render/gl/batch';
import { lookAt, mul, perspective, Stack } from '../../game/render/gl/mat';
import { MAIN_VS, MAIN_FS, FX_FS, NPL } from '../../game/render/gl/shaders';
import { drawHuman, drawStalker, type Sex } from '../../game/render/gl/character';

export interface MenuSceneProps {
  skin: { body: string; accent: string };
  sex: Sex;
  beamCol: [number, number, number];
  reduced: boolean;
}

export function MenuScene3D({ skin, sex, beamCol, reduced }: MenuSceneProps) {
  const ref = useRef(null as HTMLCanvasElement | null);
  const propsRef = useRef({ skin, sex, beamCol, reduced });
  propsRef.current = { skin, sex, beamCol, reduced };

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      gl = null;
    }
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl!.createShader(type)!;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(sh) || 'shader');
      return sh;
    };
    const mkProg = (vs: string, fs: string) => {
      const p = gl!.createProgram()!;
      gl!.attachShader(p, compile(gl!.VERTEX_SHADER, vs));
      gl!.attachShader(p, compile(gl!.FRAGMENT_SHADER, fs));
      gl!.linkProgram(p);
      return p;
    };

    let pMain: WebGLProgram;
    let pFx: WebGLProgram;
    try {
      pMain = mkProg(MAIN_VS, MAIN_FS);
      pFx = mkProg(MAIN_VS, FX_FS);
    } catch {
      return;
    }

    const mkBuf = () => {
      const vao = gl!.createVertexArray()!;
      const vbo = gl!.createBuffer()!;
      gl!.bindVertexArray(vao);
      gl!.bindBuffer(gl!.ARRAY_BUFFER, vbo);
      const st = FLOATS * 4;
      const at = (i: number, n: number, o: number) => {
        gl!.enableVertexAttribArray(i);
        gl!.vertexAttribPointer(i, n, gl!.FLOAT, false, st, o * 4);
      };
      at(0, 3, 0); at(1, 3, 3); at(2, 3, 6); at(3, 1, 9); at(4, 1, 10);
      return [vao, vbo] as const;
    };
    const [vaoS, vboS] = mkBuf();
    const [vaoD, vboD] = mkBuf();
    const [vaoF, vboF] = mkBuf();

    // Build static cinematic Panic Room corridor (width 7, length 18)
    const stat = new Batch(24000);
    const floorA = rgb('#2b3644');
    const floorB = rgb('#232c38');
    const wallC = rgb('#2a3545');
    const trimC = rgb('#141a23');
    const pilC = rgb('#1c2430');
    const hazC = rgb('#d9b02a');

    for (let z = -2; z < 16; z++) {
      for (let x = -3; x <= 3; x++) {
        const par = (x + z) & 1;
        const ao = Math.abs(x) === 3 ? 0.78 : 1.0;
        const fc: [number, number, number] = par ? [floorA[0] * ao, floorA[1] * ao, floorA[2] * ao] : [floorB[0] * ao, floorB[1] * ao, floorB[2] * ao];
        stat.box(x, -0.4, z, 1, 0.4, 1, fc, MAT.floor);
        // Ceiling tile
        stat.quad([x, 2.75, z], [x + 1, 2.75, z], [x + 1, 2.75, z + 1], [x, 2.75, z + 1], [0, -1, 0], [0.09, 0.12, 0.16], 0, MAT.wall);
      }
      // Left & right armored walls
      stat.box(-4, -0.4, z, 1, 3.2, 1, wallC, MAT.wall);
      stat.box(4, -0.4, z, 1, 3.2, 1, wallC, MAT.wall);
      // Baseboards & crown moldings
      stat.box(-3.01, 0, z, 0.05, 0.14, 1, trimC, MAT.metal);
      stat.box(3.96, 0, z, 0.05, 0.14, 1, trimC, MAT.metal);
      stat.box(-3.01, 2.55, z, 0.06, 0.16, 1, trimC, MAT.metal);
      stat.box(3.95, 2.55, z, 0.06, 0.16, 1, trimC, MAT.metal);
      // Structural ribs & recessed ceiling light fixtures every 3m
      if (z % 3 === 0) {
        stat.box(-3.02, 0.12, z + 0.15, 0.16, 2.5, 0.24, pilC, MAT.metal);
        stat.box(3.86, 0.12, z + 0.15, 0.16, 2.5, 0.24, pilC, MAT.metal);
        stat.box(-3.0, 2.54, z + 0.15, 7.0, 0.18, 0.22, trimC, MAT.metal);
        const lc: [number, number, number] = z === 6 || z === 12 ? [1.45, 0.24, 0.3] : [0.75, 0.96, 1.12];
        stat.quad([-0.65, 2.72, z + 0.38], [0.65, 2.72, z + 0.38], [0.65, 2.72, z + 0.62], [-0.65, 2.72, z + 0.62], [0, -1, 0], lc, 1.85, MAT.glow);
      } else if (z % 5 === 1) {
        stat.quad([-2.98, 0.32, z + 1], [-2.98, 0.32, z], [-2.98, 0.45, z], [-2.98, 0.45, z + 1], [1, 0, 0], hazC, 0, MAT.hazard);
        stat.quad([3.98, 0.32, z], [3.98, 0.32, z + 1], [3.98, 0.45, z + 1], [3.98, 0.45, z], [-1, 0, 0], hazC, 0, MAT.hazard);
      }
    }
    // Back bulkhead wall + glowing dimensional Exit Portal archway at z = 14.8
    stat.box(-4, -0.4, 15, 9, 3.3, 1, wallC, MAT.wall);
    stat.box(-0.95, 0, 14.65, 0.22, 2.15, 0.32, trimC, MAT.metal);
    stat.box(1.73, 0, 14.65, 0.22, 2.15, 0.32, trimC, MAT.metal);
    stat.box(-0.95, 2.02, 14.65, 2.9, 0.22, 0.34, trimC, MAT.metal);
    stat.box(-0.72, 2.1, 14.62, 2.44, 0.08, 0.08, [0.25, 0.95, 0.9], MAT.glow, 1.8);
    // Swirling energy portal membrane (MAT.portal = 11!)
    stat.box(-0.72, 0.02, 14.78, 2.44, 1.98, 0.08, [0.24, 0.88, 0.95], MAT.portal, 1.35);

    // Subtle dark wet floor sheen patches & server rack props on right side
    stat.cyl(1.4, 0.002, 6.2, 0.85, 0.85, 0.003, 18, [0.04, 0.07, 0.1], MAT.water);
    stat.cyl(-1.1, 0.002, 9.4, 0.95, 0.95, 0.003, 18, [0.04, 0.07, 0.1], MAT.water);
    stat.box(2.7, 0, 7.6, 0.92, 1.72, 0.92, rgb('#25303d'), MAT.metal);
    stat.box(2.68, 0.45, 7.82, 0.04, 0.06, 0.06, [0.3, 0.95, 0.88], MAT.glow, 1.4);
    stat.box(2.68, 0.85, 7.82, 0.04, 0.06, 0.06, [1.0, 0.25, 0.32], MAT.glow, 1.4);
    stat.box(-2.65, 0, 10.4, 0.88, 0.88, 0.88, rgb('#7a5b3c'), MAT.wood);

    gl.bindVertexArray(vaoS);
    gl.bindBuffer(gl.ARRAY_BUFFER, vboS);
    gl.bufferData(gl.ARRAY_BUFFER, stat.data.subarray(0, stat.n), gl.STATIC_DRAW);
    const nStatic = stat.verts;

    // Dummy 1x1 white shadow texture bound to unit 0 (uShadowOn = 0)
    const dummyShadow = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, dummyShadow);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

    const dyn = new Batch(12000);
    const fxb = new Batch(12000);
    const mU = (p: WebGLProgram, n: string) => gl!.getUniformLocation(p, n);

    let pxW = 2, pxH = 2;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      pxW = Math.max(2, Math.round(cv.clientWidth * dpr));
      pxH = Math.max(2, Math.round(cv.clientHeight * dpr));
      cv.width = pxW;
      cv.height = pxH;
    };
    fit();
    window.addEventListener('resize', fit);

    let mx = 0, my = 0;
    const onMove = (e: PointerEvent) => {
      mx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      my = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    let raf = 0;
    let disposed = false;
    const ident = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const plPos = new Float32Array(NPL * 4);
    const plCol = new Float32Array(NPL * 3);

    const frame = (ms: number) => {
      if (disposed || !gl) return;
      raf = requestAnimationFrame(frame);
      if (pxW < 4 || pxH < 4) return;
      const now = ms / 1000;
      const { skin: sk, sex: sx, beamCol: bc, reduced: red } = propsRef.current;

      dyn.clear();
      fxb.clear();

      // Slow cinematic camera drift looking down the corridor toward runner, Stalker & Portal
      const drift = red ? 0 : Math.sin(now * 0.34) * 0.48;
      const camX = 0.25 + drift + mx * 0.35;
      const camY = 1.48 + (red ? 0 : Math.sin(now * 0.52) * 0.08) - my * 0.14;
      const camZ = 1.35 + (red ? 0 : Math.cos(now * 0.26) * 0.25);
      const tgtX = 0.55 + mx * 0.18;
      const tgtY = 0.92;
      const tgtZ = 11.2;

      const proj = perspective(0.86, pxW / pxH, 0.15, 45);
      const view = lookAt(camX, camY, camZ, tgtX, tgtY, tgtZ);
      const vp = mul(proj, view);

      // Camera right & up vectors for dust motes
      const fvx = tgtX - camX, fvy = tgtY - camY, fvz = tgtZ - camZ;
      const fl = Math.hypot(fvx, fvy, fvz) || 1;
      const fx = fvx / fl, fy = fvy / fl, fz = fvz / fl;
      let rx = -fz, ry = 0, rz = fx;
      const rl = Math.hypot(rx, rz) || 1;
      rx /= rl; rz /= rl;
      const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;

      // 1. Player's equipped 3D Survivor standing heroically in mid-ground
      const pYaw = Math.PI / 2 - 0.12 + (red ? 0 : Math.sin(now * 0.45) * 0.08);
      drawHuman(dyn, {
        x: 0.45, y: 5.8, z: 0, face: pYaw, sex: sx, body: sk.body, accent: sk.accent,
        anim: now * 0.2, speed: 0, grounded: true, vz: 0, landT: 0, react: 'none', dying: 0, won: false, now,
        flashlight: true, tensionCol: [0.31, 0.9, 0.85],
      }, 1);

      // 2. Towering 3D Cyber-Stalker lurking deeper in the mist!
      const stX = -0.75 + (red ? 0 : Math.sin(now * 0.55) * 0.85);
      const stYaw = -Math.PI / 2 + (red ? 0 : Math.sin(now * 0.7) * 0.35);
      drawStalker(dyn, { x: stX, y: 11.4, z: 0, yaw: stYaw, anim: now * 0.65, state: 'patrol', stunT: 0, now });
      const svx = Math.cos(stYaw), svz = Math.sin(stYaw);
      fxb.lightCone(stX + svx * 0.16, 1.12, 11.4 + svz * 0.16, stX + svx * 4.6, 0.18, 11.4 + svz * 4.6, 0.08, 1.25, 14, [1.55, 0.14, 0.18], 0.09);

      // 3. Sweeping crimson hazard laser gate + spinning blade in background
      const lz = 8.4 + Math.sin(now * 1.15) * 1.1;
      for (const lx of [-2.85, 3.85]) {
        dyn.cyl(lx, 0, lz, 0.08, 0.06, 0.96, 8, rgb('#202834'), MAT.metal);
        dyn.cyl(lx, 0.96, lz, 0.06, 0.05, 0.1, 8, [1.8, 0.2, 0.26], MAT.glow, 1.8);
      }
      fxb.box(-2.85, 0.48, lz - 0.02, 6.7, 0.032, 0.04, [1.9, 0.25, 0.3], MAT.glow, 1.4);
      fxb.box(-2.85, 0.15, lz - 0.015, 6.7, 0.68, 0.03, [0.42, 0.05, 0.09], MAT.glow, 0.8);

      const bAng = now * 2.1;
      const bSt = new Stack();
      bSt.T(1.85, 0.42, 10.6).RY(-bAng);
      dyn.cyl(1.85, 0, 10.6, 0.16, 0.12, 0.56, 10, rgb('#242d39'), MAT.metal);
      dyn.boxM(bSt.m, 1.75, 0.045, 0.11, rgb('#b6c4d6'), MAT.metal);
      bSt.push().T(0, 0, 0.06); dyn.boxM(bSt.m, 1.78, 0.018, 0.025, rgb('#ff3b4a'), MAT.glow, 1.6); bSt.pop();

      // 4. Volumetric overhead light shafts + Survivor's equipped Flashlight Beam Cone
      fxb.lightCone(0.5, 2.7, 6.45, 0.5, 0.02, 6.45, 0.28, 1.75, 16, [1.3, 0.24, 0.3], 0.075);
      fxb.lightCone(0.5, 2.7, 9.45, 0.5, 0.02, 9.45, 0.28, 1.75, 16, [0.55, 0.92, 1.05], 0.065);
      const flx = 0.62, fly = 0.68, flz = 6.0;
      const fdx = Math.cos(pYaw), fdz = Math.sin(pYaw);
      fxb.lightCone(flx, fly, flz, flx + fdx * 5.2, 0.45, flz + fdz * 5.2, 0.06, 1.15, 16, [bc[0] * 0.45, bc[1] * 0.45, bc[2] * 0.45], 0.09);

      // 5. Drifting glowing 3D dust motes & warm embers
      for (let i = 0; i < 36; i++) {
        const s1 = Math.sin(i * 12.7) * 0.5 + 0.5;
        const s2 = Math.cos(i * 7.3) * 0.5 + 0.5;
        const px = -2.4 + ((s1 * 6.0 + now * 0.14) % 6.0);
        const py = 0.2 + ((s2 * 2.3 + now * 0.12) % 2.3);
        const pz = 2.6 + ((i * 0.34 + now * 0.18) % 11.5);
        const warm = i % 3 === 0;
        const c: [number, number, number] = warm ? [0.95, 0.35, 0.28] : [0.32, 0.88, 0.92];
        fxb.billboard(px, py, pz, 0.024 + (i % 4) * 0.008, rx, ry, rz, ux, uy, uz, c, 0.9);
      }

      // Upload dynamic & FX geometry
      gl.bindVertexArray(vaoD);
      gl.bindBuffer(gl.ARRAY_BUFFER, vboD);
      gl.bufferData(gl.ARRAY_BUFFER, dyn.data.subarray(0, dyn.n), gl.DYNAMIC_DRAW);
      gl.bindVertexArray(vaoF);
      gl.bindBuffer(gl.ARRAY_BUFFER, vboF);
      gl.bufferData(gl.ARRAY_BUFFER, fxb.data.subarray(0, fxb.n), gl.DYNAMIC_DRAW);

      // Dynamic lights (Portal cyan glow + sweeping laser red + emergency pulse + Stalker crimson + runner rim)
      const alarm = red ? 0.85 : 0.65 + 0.35 * Math.sin(now * 3.1);
      const pts: [number, number, number, number, number, number, number][] = [
        [0.5, 1.2, 14.3, 8.5, 0.32, 1.45, 1.65], // Exit Portal cyan bounce
        [0.5, 0.6, lz, 5.5, 1.55, 0.18, 0.24],   // Sweeping Laser crimson
        [stX, 1.2, 11.4, 5.2, 1.45 * alarm, 0.14, 0.18], // Stalker crimson aura
        [0.45, 1.65, 5.2, 5.0, 0.45, 0.78, 0.92], // Hero rim light on Runner
        [-1.8, 2.3, 6.4, 6.0, 1.15 * alarm, 0.2, 0.24], // Red ceiling beacon
      ];
      for (let i = 0; i < pts.length; i++) {
        plPos[i * 4] = pts[i][0]; plPos[i * 4 + 1] = pts[i][1]; plPos[i * 4 + 2] = pts[i][2]; plPos[i * 4 + 3] = pts[i][3];
        plCol[i * 3] = pts[i][4]; plCol[i * 3 + 1] = pts[i][5]; plCol[i * 3 + 2] = pts[i][6];
      }

      gl.viewport(0, 0, pxW, pxH);
      gl.clearColor(0.02, 0.03, 0.05, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);

      gl.useProgram(pMain);
      gl.uniformMatrix4fv(mU(pMain, 'uVP'), false, vp);
      gl.uniformMatrix4fv(mU(pMain, 'uLVP'), false, ident);
      gl.uniform3f(mU(pMain, 'uCam'), camX, camY, camZ);
      gl.uniform3f(mU(pMain, 'uTgt'), tgtX, tgtY, tgtZ);
      gl.uniform1f(mU(pMain, 'uOccR'), 0); gl.uniform1f(mU(pMain, 'uOccOn'), 0);
      gl.uniform3f(mU(pMain, 'uAmbUp'), 0.18, 0.24, 0.32);
      gl.uniform3f(mU(pMain, 'uAmbDn'), 0.06, 0.08, 0.12);
      gl.uniform3f(mU(pMain, 'uSunDir'), 0.25, 0.92, -0.28);
      gl.uniform3f(mU(pMain, 'uSunCol'), 0.26, 0.32, 0.42);
      gl.uniform1f(mU(pMain, 'uShadowOn'), 0); gl.uniform1f(mU(pMain, 'uShadowTexel'), 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dummyShadow); gl.uniform1i(mU(pMain, 'uShadow'), 0);
      gl.uniform3f(mU(pMain, 'uFog'), 0.02, 0.032, 0.05);
      gl.uniform1f(mU(pMain, 'uFogD'), 0.048);
      gl.uniform4fv(mU(pMain, 'uPL'), plPos); gl.uniform3fv(mU(pMain, 'uPLC'), plCol); gl.uniform1i(mU(pMain, 'uNPL'), pts.length);
      gl.uniform3f(mU(pMain, 'uFlPos'), flx, fly, flz);
      gl.uniform3f(mU(pMain, 'uFlDir'), fdx, -0.05, fdz);
      gl.uniform3f(mU(pMain, 'uFlCol'), bc[0], bc[1], bc[2]);
      gl.uniform1f(mU(pMain, 'uFlCos'), Math.cos(0.46));
      gl.uniform1f(mU(pMain, 'uFlOn'), 0.95);
      gl.uniform1f(mU(pMain, 'uTime'), now);
      gl.uniform3f(mU(pMain, 'uPlayer'), 0.45, 0, 5.8);
      gl.uniform1f(mU(pMain, 'uSight'), 40);
      gl.uniform1f(mU(pMain, 'uFx'), 0);
      gl.uniform1f(mU(pMain, 'uAlpha'), 1);
      gl.uniform1f(mU(pMain, 'uHdr'), 0);

      gl.bindVertexArray(vaoS); gl.drawArrays(gl.TRIANGLES, 0, nStatic);
      gl.bindVertexArray(vaoD); gl.drawArrays(gl.TRIANGLES, 0, dyn.verts);

      // Additive volumetric cones, lasers & drifting embers
      gl.disable(gl.CULL_FACE); gl.useProgram(pFx); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.uniformMatrix4fv(mU(pFx, 'uVP'), false, vp);
      gl.uniformMatrix4fv(mU(pFx, 'uLVP'), false, ident);
      gl.uniform3f(mU(pFx, 'uCam'), camX, camY, camZ);
      gl.uniform3f(mU(pFx, 'uFog'), 0.02, 0.032, 0.05);
      gl.uniform1f(mU(pFx, 'uFogD'), 0.04);
      gl.uniform1f(mU(pFx, 'uTime'), now);
      gl.bindVertexArray(vaoF); gl.drawArrays(gl.TRIANGLES, 0, fxb.verts);
      gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      window.removeEventListener('pointermove', onMove);
      if (gl) {
        for (const v of [vaoS, vaoD, vaoF]) gl.deleteVertexArray(v);
        for (const b of [vboS, vboD, vboF]) gl.deleteBuffer(b);
        gl.deleteTexture(dummyShadow);
        gl.deleteProgram(pMain);
        gl.deleteProgram(pFx);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }, []);

  return <canvas ref={ref} className="backdrop" aria-hidden="true" />;
}
