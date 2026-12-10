import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import {
  GameLevel,
  GameMode,
  MAX_CONTEST_QUESTIONS,
  ContestQuestionPublic,
  ContestDeckPublic,
  generateContestCode,
  selectContestPackIds,
  buildPublicContestQuestions,
  buildPublicContestMemoryDeck,
  gradeContestWordAnswer,
  gradeContestClinicalAnswer,
  gradeContestTrueFalseAnswer,
  validateContestMemoryPair,
} from './src/data/radiographicGameData';
import type {
  ContestPlayerState,
  ContestQuestionSolverState,
  ContestRoomSnapshot,
  ContestRoomStatus,
  ContestSharedMatchClaim,
  ScrabbleMoveRecord,
} from './src/types/contest';
import {
  ScrabbleBoard,
  ScrabbleTile,
  ScrabblePlacement,
  createEmptyScrabbleBoard,
  createSeededTileBag,
  drawScrabbleTiles,
  swapScrabbleTilesInBag,
  validateAndScoreScrabbleMove,
  computeEndOfGameRackDelta,
} from './src/data/scrabbleEngine';

dotenv.config();

const app = express();
function resolveServerPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = parseInt(process.argv[portFlagIdx + 1], 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const eqFlag = process.argv.find((a) => a.startsWith('--port='));
  if (eqFlag) {
    const parsed = parseInt(eqFlag.slice('--port='.length), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (process.env.NODE_ENV !== 'production') {
    return 3000;
  }
  return process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
}

const port = resolveServerPort();

// Enable large file uploads (50MB) for educational PDF textbooks, slides & high-res radiography scans
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Ensure public/uploads directory exists and is statically served
const uploadsDir = path.resolve('public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Serve Digital Asset Links for Google Play Store TWA verification
app.get('/.well-known/assetlinks.json', (_req, res) => {
  const assetLinksPath = path.resolve('public', '.well-known', 'assetlinks.json');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.sendFile(assetLinksPath);
});

// Configure Cloudinary strictly from environment variables (no hardcoded fallback secrets)
const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const API_KEY = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;

if (process.env.CLOUDINARY_URL) {
  cloudinary.config();
} else if (CLOUD_NAME && API_KEY && API_SECRET) {
  cloudinary.config({
    cloud_name: CLOUD_NAME,
    api_key: API_KEY,
    api_secret: API_SECRET,
    secure: true,
  });
}

// Dedicated Upload endpoint for Cloudinary & educational assets
app.post('/api/upload', async (req, res) => {
  try {
    const { fileData, fileName, folder = 'studirad' } = req.body;
    if (!fileData) {
      return res.status(400).json({ error: 'fileData (base64 data URL) is required' });
    }

    const hasCloudinary = Boolean(
      process.env.CLOUDINARY_URL ||
      (CLOUD_NAME && API_KEY && API_SECRET)
    );

    // Try Cloudinary first if configured
    if (hasCloudinary) {
      try {
        const cleanPublicId = fileName
          ? `${Date.now()}_${fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_')}`
          : undefined;

        const uploadRes = await cloudinary.uploader.upload(fileData, {
          folder,
          resource_type: 'auto',
          public_id: cleanPublicId,
        });

        return res.json({
          url: uploadRes.secure_url,
          publicId: uploadRes.public_id,
          provider: 'cloudinary',
        });
      } catch (cloudErr) {
        console.warn('Cloudinary upload warning, saving to local public server store:', cloudErr);
      }
    }

    // Direct local public server storage: completely bypasses CORS, zero third-party preflight blocks
    const matches = fileData.match(/^data:([A-Za-z-+/0-9]+);base64,(.+)$/);
    let buffer: Buffer;
    let ext = 'bin';

    if (matches && matches.length === 3) {
      const mime = matches[1];
      buffer = Buffer.from(matches[2], 'base64');
      if (fileName && fileName.includes('.')) {
        ext = fileName.split('.').pop() || 'bin';
      } else {
        ext = mime.split('/')[1] || 'bin';
      }
    } else {
      buffer = Buffer.from(fileData, 'base64');
      if (fileName && fileName.includes('.')) {
        ext = fileName.split('.').pop() || 'bin';
      }
    }

    const cleanBaseName = fileName ? fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') : 'file';
    const uniqueFileName = `${Date.now()}_${cleanBaseName}.${ext}`;
    const filePath = path.join(uploadsDir, uniqueFileName);
    fs.writeFileSync(filePath, buffer);

    const publicUrl = `/uploads/${uniqueFileName}`;
    return res.json({
      url: publicUrl,
      provider: 'local_server',
    });
  } catch (err: any) {
    console.error('Upload processing error:', err);
    return res.status(500).json({ error: err?.message || 'Failed to process file upload' });
  }
});

// Safe proxy for reading study materials (PDF, text, markdown) when third-party hosts restrict CORS/framing
app.get('/api/material-proxy', async (req, res) => {
  try {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'url query parameter is required' });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return res.status(400).json({ error: 'Unsupported protocol' });
    }

    const host = parsed.hostname.toLowerCase();
    const isPrivateOrLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

    if (isPrivateOrLocal) {
      return res.status(403).json({ error: 'Host not permitted' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const upstream = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'StudiRad-Reader/1.0',
        Accept: 'application/pdf,text/plain,text/markdown,text/*,application/octet-stream,*/*',
      },
    }).finally(() => clearTimeout(timeout));

    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Upstream returned ${upstream.status}` });
    }

    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength > 35 * 1024 * 1024) {
      return res.status(413).json({ error: 'Material exceeds 35MB reader limit' });
    }

    const buf = Buffer.from(arrayBuf);
    let contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    // Infer PDF from magic header if upstream served generic octet-stream
    if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF') {
      contentType = 'application/pdf';
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(buf);
  } catch (err: any) {
    console.warn('Material proxy error:', err?.message || err);
    return res.status(502).json({ error: 'Could not load remote material stream' });
  }
});

// API route for AI Tutor providing real radiography answers via Gemini
app.post('/api/ai-tutor', async (req, res) => {
  try {
    const { message, conversationHistory } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn('GEMINI_API_KEY environment variable is not set.');
      return res.status(500).json({ 
        error: 'AI service configuration error: GEMINI_API_KEY is not configured on the server.' 
      });
    }

    const ai = new GoogleGenAI({ apiKey });

    // Build chat history contents
    const contents: any[] = [];
    if (Array.isArray(conversationHistory)) {
      for (const msg of conversationHistory.slice(-8)) {
        if (msg.sender === 'user') {
          contents.push({ role: 'user', parts: [{ text: msg.text }] });
        } else if (msg.sender === 'ai' && msg.id !== 'msg_welcome') {
          contents.push({ role: 'model', parts: [{ text: msg.text }] });
        }
      }
    }
    contents.push({ role: 'user', parts: [{ text: message }] });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents,
      config: {
        systemInstruction: `You are StudiRad AI, a premier clinical radiography and diagnostic imaging tutor for radiography students, clinical interns, radiographers, and sonographers.

Provide clear, structured, and clinically accurate answers covering:
- Radiographic physics & imaging technology (X-ray tubes, kVp/mAs exposure, digital detectors, grids, filtration, CT pitch & reconstruction, MRI pulse sequences & relaxation times).
- Anatomical positioning protocols, projection criteria, immobilized trauma series, and patient safety.
- Radiation protection principles (ALARA, inverse square law, collimation, shielding, IR(ME)R, Diagnostic Reference Levels).
- Sectional anatomy (cross-sectional CT/MRI, axial/coronal/sagittal planes) and pathology recognition.
- Clinical image critiquing, common diagnostic pitfalls, and artifact recognition.

Formatting rules:
- Use clean Markdown with bold headings, concise bullet points, and numbered steps.
- Highlight practical clinical tips with 💡 and safety/emergency warnings with ⚠️ where appropriate.
- Keep explanations clear and formatted for mobile reading.
- At the very end of your response, provide 2 short, relevant follow-up questions in this exact tag format:
[FOLLOW_UPS]
First follow-up question?
Second follow-up question?
[/FOLLOW_UPS]`,
      },
    });

    const fullText = response.text || '';
    
    // Parse out follow ups if present
    let text = fullText;
    const followUps: string[] = [];
    const followUpMatch = fullText.match(/\[FOLLOW_UPS\]([\s\S]*?)\[\/FOLLOW_UPS\]/);
    if (followUpMatch) {
      text = fullText.replace(/\[FOLLOW_UPS\][\s\S]*?\[\/FOLLOW_UPS\]/, '').trim();
      const rawLines = followUpMatch[1]
        .split('\n')
        .map((l) => l.replace(/^[-*•\d.]+\s*/, '').trim())
        .filter(Boolean);
      followUps.push(...rawLines.slice(0, 3));
    }

    return res.json({
      text,
      followUps: followUps.length > 0 ? followUps : [
        'Can you explain this in simpler terms?',
        'Give me a practice viva question on this topic',
      ],
    });
  } catch (error: any) {
    console.error('AI Tutor API error:', error);
    return res.status(500).json({ 
      error: error?.message || 'Failed to generate answer from StudiRad AI' 
    });
  }
});

// =============================================================================
// REAL-TIME CONTEST WEBSOCKET ENGINE (/ws/contest)
// =============================================================================
interface ConnectedPresence {
  socket: WebSocket;
  userId: string;
  fullName: string;
  role: string;
  openToContest: boolean;
}

interface InternalPlayer extends ContestPlayerState {
  answeredItemIds: Set<string>;
  matchedPairIds: Set<string>;
  wrongAttemptsOnCurrent: number;
  scrabbleRack: ScrabbleTile[];
}

interface InternalContestRoom {
  roomCode: string;
  mode: GameMode;
  level: GameLevel;
  seed: string;
  questionIds: string[];
  questionCount?: number;
  deckId?: string;
  questions: ContestQuestionPublic[];
  deck: ContestDeckPublic | null;
  status: ContestRoomStatus;
  hostId: string;
  durationSec: number;
  countdownSec: number;
  remainingSec: number;
  startedAt: number | null;
  winnerId: string | null;
  forfeitByUserId?: string;
  players: Map<string, InternalPlayer>;
  sharedRoundIndex: number;
  sharedRoundDeadlineAt: number | null;
  sharedGraceTimer: ReturnType<typeof setTimeout> | null;
  sharedMatchedPairs: Map<string, ContestSharedMatchClaim>;
  questionSolvers: Map<string, ContestQuestionSolverState>;
  scrabbleBoard: ScrabbleBoard;
  scrabbleBag: ScrabbleTile[];
  scrabbleTurnUserId: string | null;
  scrabbleTurnDeadlineAt: number | null;
  scrabbleTurnTimer: ReturnType<typeof setTimeout> | null;
  scrabblePassStreak: number;
  scrabbleTurnNumber: number;
  scrabbleMoves: ScrabbleMoveRecord[];
  countdownTimer: ReturnType<typeof setInterval> | null;
  matchTimer: ReturnType<typeof setInterval> | null;
  disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

const presenceBySocket = new Map<WebSocket, ConnectedPresence>();
const socketsByUser = new Map<string, Set<WebSocket>>();
const liveRooms = new Map<string, InternalContestRoom>();

function isRegisteredUserId(userId?: string): boolean {
  return Boolean(userId && userId !== 'guest' && !userId.startsWith('guest_'));
}

function sendWs(socket: WebSocket | undefined, event: string, data: any): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify({ event, data }));
  } catch {}
}

function sendToUser(userId: string, event: string, data: any): void {
  const userSockets = socketsByUser.get(userId);
  if (!userSockets) return;
  userSockets.forEach((sock) => sendWs(sock, event, data));
}

function getPresenceSnapshot() {
  const onlineUserIds = Array.from(socketsByUser.keys());
  const openSet = new Set<string>();
  presenceBySocket.forEach((p) => {
    if (p.openToContest) openSet.add(p.userId);
  });
  return {
    onlineUserIds,
    openToContestUserIds: Array.from(openSet),
  };
}

function broadcastPresenceSnapshot(): void {
  const snap = getPresenceSnapshot();
  presenceBySocket.forEach((_p, sock) => {
    sendWs(sock, 'presence:snapshot', snap);
  });
}

const SCRABBLE_TURN_DURATION_SEC = 60;

function serializeRoom(room: InternalContestRoom, viewerUserId?: string): ContestRoomSnapshot {
  const players: ContestPlayerState[] = Array.from(room.players.values()).map((p) => ({
    userId: p.userId,
    fullName: p.fullName,
    role: p.role,
    score: p.score,
    correctCount: p.correctCount,
    roundIndex: p.roundIndex,
    totalRounds: p.totalRounds,
    streak: p.streak,
    movesCount: p.movesCount,
    finished: p.finished,
    elapsedMs: p.elapsedMs,
    connected: p.connected,
  }));

  const includeContent = room.status === 'active' || room.status === 'completed';
  const rackCounts: Record<string, number> = {};
  let myRack: ScrabbleTile[] = [];
  let opponentRackCount = 0;

  room.players.forEach((p) => {
    rackCounts[p.userId] = p.scrabbleRack?.length || 0;
    if (viewerUserId && p.userId === viewerUserId) {
      myRack = p.scrabbleRack || [];
    } else if (viewerUserId) {
      opponentRackCount = p.scrabbleRack?.length || 0;
    }
  });

  return {
    roomCode: room.roomCode,
    mode: room.mode,
    level: room.level,
    seed: room.seed,
    status: room.status,
    hostId: room.hostId,
    durationSec: room.durationSec,
    questionCount: room.questionCount,
    countdownSec: room.countdownSec,
    remainingSec: room.remainingSec,
    players,
    winnerId: room.winnerId,
    forfeitByUserId: room.forfeitByUserId,
    questions:
      includeContent && room.mode !== 'memory_match' && room.mode !== 'word_scramble'
        ? room.questions
        : undefined,
    deck: includeContent && room.mode === 'memory_match' ? room.deck : undefined,
    sharedRoundIndex: room.sharedRoundIndex,
    sharedRoundDeadlineAt: room.sharedRoundDeadlineAt,
    sharedMatchedPairs: Object.fromEntries(room.sharedMatchedPairs.entries()),
    questionSolvers: Object.fromEntries(room.questionSolvers.entries()),
    scrabble:
      room.mode === 'word_scramble' && includeContent
        ? {
            board: room.scrabbleBoard,
            bagCount: room.scrabbleBag.length,
            myRack,
            opponentRackCount,
            rackCounts,
            turnUserId: room.scrabbleTurnUserId,
            turnDeadlineAt: room.scrabbleTurnDeadlineAt,
            turnDurationSec: SCRABBLE_TURN_DURATION_SEC,
            passStreak: room.scrabblePassStreak,
            turnNumber: room.scrabbleTurnNumber,
            moveHistory: room.scrabbleMoves,
          }
        : undefined,
  };
}

function broadcastRoomState(room: InternalContestRoom, eventName: 'contest:state' | 'contest:finished' = 'contest:state'): void {
  room.players.forEach((p) => {
    sendToUser(p.userId, eventName, serializeRoom(room, p.userId));
  });
}

function ensureUserSocket(socket: WebSocket, userId: string, fullName?: string, role?: string): void {
  if (!isRegisteredUserId(userId)) return;
  if (!presenceBySocket.has(socket)) {
    presenceBySocket.set(socket, {
      socket,
      userId,
      fullName: fullName || 'Radiography Scholar',
      role: role || 'Radiographer',
      openToContest: false,
    });
  }
  if (!socketsByUser.has(userId)) {
    socketsByUser.set(userId, new Set());
  }
  socketsByUser.get(userId)!.add(socket);
}

function clearRoomTimers(room: InternalContestRoom): void {
  if (room.countdownTimer) {
    clearInterval(room.countdownTimer);
    room.countdownTimer = null;
  }
  if (room.matchTimer) {
    clearInterval(room.matchTimer);
    room.matchTimer = null;
  }
  if (room.sharedGraceTimer) {
    clearTimeout(room.sharedGraceTimer);
    room.sharedGraceTimer = null;
  }
  if (room.scrabbleTurnTimer) {
    clearTimeout(room.scrabbleTurnTimer);
    room.scrabbleTurnTimer = null;
  }
  room.disconnectTimers.forEach((t) => clearTimeout(t));
  room.disconnectTimers.clear();
}

function scheduleRoomCleanup(room: InternalContestRoom): void {
  if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
  // Invite rooms & codes expire after 15 minutes
  room.cleanupTimer = setTimeout(() => {
    clearRoomTimers(room);
    liveRooms.delete(room.roomCode);
  }, 15 * 60 * 1000);
}

function resolveWinnerId(room: InternalContestRoom): string {
  const list = Array.from(room.players.values());
  if (list.length < 2) return list[0]?.userId || 'draw';
  const [a, b] = list;
  if (a.score !== b.score) return a.score > b.score ? a.userId : b.userId;
  if (a.correctCount !== b.correctCount) return a.correctCount > b.correctCount ? a.userId : b.userId;
  if (a.finished && b.finished && a.elapsedMs !== b.elapsedMs) {
    return a.elapsedMs < b.elapsedMs ? a.userId : b.userId;
  }
  return 'draw';
}

function finishRoom(room: InternalContestRoom, explicitWinnerId?: string, forfeitByUserId?: string): void {
  if (room.status === 'completed') return;
  clearRoomTimers(room);
  room.status = 'completed';
  room.forfeitByUserId = forfeitByUserId;
  room.winnerId = explicitWinnerId || resolveWinnerId(room);
  broadcastRoomState(room, 'contest:finished');
  scheduleRoomCleanup(room);
}

function finalizeScrabbleRackAdjustments(room: InternalContestRoom): void {
  if (room.mode !== 'word_scramble') return;
  const racksById: Record<string, ScrabbleTile[]> = {};
  room.players.forEach((p) => {
    racksById[p.userId] = p.scrabbleRack || [];
  });
  const deltas = computeEndOfGameRackDelta(racksById);
  room.players.forEach((p) => {
    p.score = Math.max(0, p.score + (deltas[p.userId] || 0));
    p.finished = true;
    p.elapsedMs = room.startedAt ? Date.now() - room.startedAt : room.durationSec * 1000;
  });
}

function advanceScrabbleTurn(room: InternalContestRoom): void {
  if (room.scrabbleTurnTimer) {
    clearTimeout(room.scrabbleTurnTimer);
    room.scrabbleTurnTimer = null;
  }
  if (room.status !== 'active' || room.mode !== 'word_scramble') return;

  const playerIds = Array.from(room.players.keys());
  if (playerIds.length === 0) return;
  const curIdx = room.scrabbleTurnUserId ? playerIds.indexOf(room.scrabbleTurnUserId) : -1;
  const nextUserId = playerIds[(curIdx + 1) % playerIds.length];

  room.scrabbleTurnUserId = nextUserId;
  room.scrabbleTurnNumber += 1;
  room.scrabbleTurnDeadlineAt = Date.now() + SCRABBLE_TURN_DURATION_SEC * 1000;

  room.scrabbleTurnTimer = setTimeout(() => {
    if (room.status !== 'active' || room.mode !== 'word_scramble') return;
    const timedOutPlayer = room.players.get(nextUserId);
    room.scrabblePassStreak += 1;
    room.scrabbleMoves = [
      {
        id: `mv_timeout_${Date.now()}`,
        userId: nextUserId,
        playerName: timedOutPlayer?.fullName || 'Player',
        type: 'pass',
        points: 0,
        wordsFormed: [],
        createdAt: Date.now(),
      },
      ...room.scrabbleMoves,
    ].slice(0, 30);

    if (room.scrabblePassStreak >= 4) {
      finalizeScrabbleRackAdjustments(room);
      finishRoom(room);
      return;
    }

    advanceScrabbleTurn(room);
    broadcastRoomState(room);
  }, SCRABBLE_TURN_DURATION_SEC * 1000);
}

function startRoomCountdown(room: InternalContestRoom): void {
  if (room.status !== 'waiting' || room.players.size < 2) return;
  clearRoomTimers(room);
  room.status = 'countdown';
  room.countdownSec = 3;
  broadcastRoomState(room);

  room.countdownTimer = setInterval(() => {
    room.countdownSec -= 1;
    if (room.countdownSec > 0) {
      broadcastRoomState(room);
      return;
    }

    if (room.countdownTimer) {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
    }

    room.status = 'active';
    room.startedAt = Date.now();
    room.remainingSec = room.durationSec;

    if (room.mode === 'word_scramble') {
      room.scrabbleBoard = createEmptyScrabbleBoard();
      let bag = createSeededTileBag(room.seed);
      room.players.forEach((p) => {
        const { drawn, remainingBag } = drawScrabbleTiles(bag, 7);
        p.scrabbleRack = drawn;
        bag = remainingBag;
      });
      room.scrabbleBag = bag;
      room.scrabblePassStreak = 0;
      room.scrabbleTurnNumber = 0;
      room.scrabbleMoves = [];
      room.scrabbleTurnUserId = null;
      advanceScrabbleTurn(room);
    }

    broadcastRoomState(room);

    room.matchTimer = setInterval(() => {
      if (room.status !== 'active') return;
      room.remainingSec -= 1;
      if (room.remainingSec <= 0) {
        room.remainingSec = 0;
        if (room.mode === 'word_scramble') {
          finalizeScrabbleRackAdjustments(room);
        } else {
          room.players.forEach((p) => {
            if (!p.finished) {
              p.finished = true;
              p.elapsedMs = room.startedAt ? Date.now() - room.startedAt : room.durationSec * 1000;
            }
          });
        }
        finishRoom(room);
      } else if (room.remainingSec % 5 === 0 || room.remainingSec <= 10) {
        broadcastRoomState(room);
      }
    }, 1000);
  }, 1000);
}

function countConnectedPlayers(room: InternalContestRoom): number {
  let count = 0;
  room.players.forEach((p) => {
    if (p.connected) count += 1;
  });
  return count;
}

function createRoomInstance(params: {
  roomCode?: string;
  mode: GameMode;
  level: GameLevel;
  seed?: string;
  questionIds?: string[];
  questionCount?: number;
  deckId?: string;
  durationSec?: number;
  initialConnected?: boolean;
  host: { userId: string; fullName: string; role: string };
}): InternalContestRoom {
  const code = (params.roomCode || generateContestCode()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const seed = params.seed || `${code}_${Date.now()}`;
  const clampedCount =
    params.mode === 'memory_match' || params.mode === 'word_scramble'
      ? undefined
      : Math.max(
          5,
          Math.min(
            MAX_CONTEST_QUESTIONS,
            Math.round(
              Array.isArray(params.questionIds) && params.questionIds.length > 0
                ? params.questionIds.length
                : params.questionCount || 10
            )
          )
        );
  const selected =
    Array.isArray(params.questionIds) && params.questionIds.length > 0
      ? { questionIds: params.questionIds, deckId: params.deckId || params.questionIds[0] }
      : selectContestPackIds(params.mode, params.level, seed, clampedCount || 10);

  const questions =
    params.mode === 'memory_match' || params.mode === 'word_scramble'
      ? []
      : buildPublicContestQuestions(params.mode, selected.questionIds, seed);
  const deck =
    params.mode === 'memory_match'
      ? buildPublicContestMemoryDeck(selected.deckId || selected.questionIds[0], seed)
      : null;

  const totalRounds =
    params.mode === 'memory_match'
      ? deck?.pairCount || 10
      : params.mode === 'word_scramble'
      ? 0
      : questions.length;
  const defaultDuration =
    params.mode === 'memory_match'
      ? params.level === 'difficult'
        ? 180
        : 135
      : params.mode === 'word_scramble'
      ? params.level === 'difficult'
        ? 300
        : 240
      : params.mode === 'clinical_case'
      ? Math.min(900, Math.max(150, (clampedCount || 10) * 18))
      : params.mode === 'true_false'
      ? Math.min(900, Math.max(60, (clampedCount || 10) * 8))
      : Math.min(900, Math.max(90, (clampedCount || 10) * 12));
  const parsedDuration = Number(params.durationSec);
  const durationSec =
    Number.isFinite(parsedDuration) && parsedDuration > 0
      ? Math.min(900, Math.max(30, Math.round(parsedDuration)))
      : defaultDuration;

  const room: InternalContestRoom = {
    roomCode: code,
    mode: params.mode,
    level: params.level,
    seed,
    questionIds: selected.questionIds,
    questionCount: clampedCount,
    deckId: deck?.id || selected.deckId,
    questions,
    deck,
    status: 'waiting',
    hostId: params.host.userId,
    durationSec,
    countdownSec: 3,
    remainingSec: durationSec,
    startedAt: null,
    winnerId: null,
    players: new Map(),
    sharedRoundIndex: 0,
    sharedRoundDeadlineAt: null,
    sharedGraceTimer: null,
    sharedMatchedPairs: new Map(),
    questionSolvers: new Map(),
    scrabbleBoard: createEmptyScrabbleBoard(),
    scrabbleBag: [],
    scrabbleTurnUserId: null,
    scrabbleTurnDeadlineAt: null,
    scrabbleTurnTimer: null,
    scrabblePassStreak: 0,
    scrabbleTurnNumber: 0,
    scrabbleMoves: [],
    countdownTimer: null,
    matchTimer: null,
    disconnectTimers: new Map(),
    cleanupTimer: null,
  };

  room.players.set(params.host.userId, {
    userId: params.host.userId,
    fullName: params.host.fullName || 'Radiography Scholar',
    role: params.host.role || 'Radiographer',
    score: 0,
    correctCount: 0,
    roundIndex: 0,
    totalRounds,
    streak: 0,
    movesCount: 0,
    finished: false,
    elapsedMs: 0,
    connected: params.initialConnected !== false,
    answeredItemIds: new Set(),
    matchedPairIds: new Set(),
    wrongAttemptsOnCurrent: 0,
    scrabbleRack: [],
  });

  liveRooms.set(code, room);
  scheduleRoomCleanup(room);
  return room;
}

function handleWsMessage(socket: WebSocket, raw: string): void {
  let parsed: { event?: string; data?: Record<string, any> };
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  const event = parsed.event;
  const data = parsed.data || {};

  if (event === 'contest:identify') {
    const { userId, fullName, role, openToContest } = data;
    if (!isRegisteredUserId(userId)) {
      sendWs(socket, 'presence:snapshot', getPresenceSnapshot());
      return;
    }

    const prevPresence = presenceBySocket.get(socket);
    if (prevPresence && prevPresence.userId !== userId) {
      socketsByUser.get(prevPresence.userId)?.delete(socket);
    }

    presenceBySocket.set(socket, {
      socket,
      userId,
      fullName: fullName || 'Radiography Scholar',
      role: role || 'Radiographer',
      openToContest: Boolean(openToContest),
    });

    if (!socketsByUser.has(userId)) {
      socketsByUser.set(userId, new Set());
    }
    socketsByUser.get(userId)!.add(socket);

    // Cancel any active disconnect timers for this user
    liveRooms.forEach((room) => {
      const p = room.players.get(userId);
      if (p) {
        p.connected = true;
        const timer = room.disconnectTimers.get(userId);
        if (timer) {
          clearTimeout(timer);
          room.disconnectTimers.delete(userId);
        }
        sendWs(socket, 'contest:state', serializeRoom(room, userId));
        if (room.status === 'waiting' && countConnectedPlayers(room) >= 2) {
          startRoomCountdown(room);
        }
      }
    });

    broadcastPresenceSnapshot();
    return;
  }

  if (event === 'contest:signout') {
    const p = presenceBySocket.get(socket);
    if (p) {
      socketsByUser.get(p.userId)?.delete(socket);
      if (socketsByUser.get(p.userId)?.size === 0) {
        socketsByUser.delete(p.userId);
      }
      presenceBySocket.delete(socket);
      broadcastPresenceSnapshot();
    }
    return;
  }

  if (event === 'presence:toggle') {
    const p = presenceBySocket.get(socket);
    if (!p || !isRegisteredUserId(p.userId)) return;
    const open = Boolean(data.openToContest);
    socketsByUser.get(p.userId)?.forEach((sock) => {
      const entry = presenceBySocket.get(sock);
      if (entry) entry.openToContest = open;
    });
    broadcastPresenceSnapshot();
    return;
  }

  if (event === 'challenge:send') {
    const { targetUserId, roomCode, mode, level, seed, questionCount, durationSec, userId, fullName, role } = data;
    if (!isRegisteredUserId(userId) || !isRegisteredUserId(targetUserId)) {
      sendWs(socket, 'contest:error', {
        code: 'AUTH_REQUIRED',
        message: 'Both contestants must be verified registered StudiRad users.',
      });
      return;
    }

    let room = roomCode ? liveRooms.get(String(roomCode).toUpperCase()) : undefined;
    if (!room) {
      room = createRoomInstance({
        roomCode,
        mode: (mode || 'clinical_case') as GameMode,
        level: (level || 'easy') as GameLevel,
        seed,
        questionCount,
        durationSec,
        initialConnected: false,
        host: { userId, fullName: fullName || 'Scholar', role: role || 'Radiographer' },
      });
    }

    sendWs(socket, 'contest:state', serializeRoom(room, userId));
    sendToUser(targetUserId, 'challenge:incoming', {
      roomCode: room.roomCode,
      fromUserId: userId,
      fromName: fullName || 'Radiography Scholar',
      fromRole: role || 'Radiographer',
      mode: room.mode,
      level: room.level,
      durationSec: room.durationSec,
      questionCount: room.questionCount,
      createdAt: new Date().toISOString(),
    });
    return;
  }

  if (event === 'challenge:decline') {
    const code = String(data.roomCode || '').toUpperCase();
    const room = liveRooms.get(code);
    if (room && room.status === 'waiting') {
      sendToUser(room.hostId, 'challenge:declined', {
        roomCode: room.roomCode,
        byUserId: data.userId || '',
        byName: data.fullName || 'Opponent',
      });
    }
    return;
  }

  if (event === 'contest:create') {
    const { roomCode, mode, level, seed, questionIds, questionCount, deckId, durationSec, userId, fullName, role } = data;
    if (!isRegisteredUserId(userId)) {
      sendWs(socket, 'contest:error', {
        code: 'AUTH_REQUIRED',
        message: 'Sign in with a verified account to create a game invite.',
      });
      return;
    }

    ensureUserSocket(socket, userId, fullName, role);

    const normalizedCode = roomCode ? String(roomCode).toUpperCase() : '';
    const existing = normalizedCode ? liveRooms.get(normalizedCode) : undefined;
    const room = existing || createRoomInstance({
      roomCode: normalizedCode || undefined,
      mode: (mode || 'clinical_case') as GameMode,
      level: (level || 'easy') as GameLevel,
      seed,
      questionIds,
      questionCount,
      deckId,
      durationSec,
      host: { userId, fullName: fullName || 'Radiography Scholar', role: role || 'Radiographer' },
    });

    if (!room.players.has(userId) && room.players.size < 2) {
      const totalRounds =
        room.mode === 'memory_match' ? room.deck?.pairCount || 10 : room.questions.length;
      room.players.set(userId, {
        userId,
        fullName: fullName || 'Radiography Scholar',
        role: role || 'Radiographer',
        score: 0,
        correctCount: 0,
        roundIndex: 0,
        totalRounds,
        streak: 0,
        movesCount: 0,
        finished: false,
        elapsedMs: 0,
        connected: true,
        answeredItemIds: new Set(),
        matchedPairIds: new Set(),
        wrongAttemptsOnCurrent: 0,
        scrabbleRack: [],
      });
    }

    const hostPlayer = room.players.get(userId);
    if (hostPlayer) hostPlayer.connected = true;

    broadcastRoomState(room);
    if (room.status === 'waiting' && countConnectedPlayers(room) >= 2) {
      startRoomCountdown(room);
    }
    return;
  }

  if (event === 'contest:join') {
    const { roomCode, mode, level, seed, questionIds, questionCount, deckId, durationSec, userId, fullName, role } = data;
    if (!isRegisteredUserId(userId)) {
      sendWs(socket, 'contest:error', {
        code: 'AUTH_REQUIRED',
        message: 'Please sign in or create a free account to join this game.',
      });
      return;
    }

    ensureUserSocket(socket, userId, fullName, role);

    const normalizedCode = String(roomCode || '').toUpperCase().trim();
    if (!normalizedCode) {
      sendWs(socket, 'contest:error', { message: 'Invite code is required.' });
      return;
    }

    let room = liveRooms.get(normalizedCode);
    if (!room) {
      // Auto-rehydrate waiting room if Firestore invite was created earlier
      if (mode && level) {
        room = createRoomInstance({
          roomCode: normalizedCode,
          mode: mode as GameMode,
          level: level as GameLevel,
          seed,
          questionIds,
          questionCount,
          deckId,
          durationSec,
          host: { userId, fullName: fullName || 'Radiography Scholar', role: role || 'Radiographer' },
        });
        sendWs(socket, 'contest:state', serializeRoom(room, userId));
        return;
      }
      sendWs(socket, 'contest:error', {
        code: 'ROOM_NOT_FOUND',
        message: 'Could not find an active game for that code. It may have expired (15 min limit).',
      });
      return;
    }

    const existingPlayer = room.players.get(userId);
    if (existingPlayer) {
      existingPlayer.connected = true;
      const t = room.disconnectTimers.get(userId);
      if (t) {
        clearTimeout(t);
        room.disconnectTimers.delete(userId);
      }
      broadcastRoomState(room);
      if (room.status === 'waiting' && countConnectedPlayers(room) >= 2) {
        startRoomCountdown(room);
      }
      return;
    }

    if (room.players.size >= 2) {
      sendWs(socket, 'contest:error', {
        code: 'ROOM_FULL',
        message: 'This game room is already full (only 1 invited friend can join).',
      });
      return;
    }

    if (room.status === 'completed') {
      sendWs(socket, 'contest:error', {
        code: 'ROOM_ENDED',
        message: 'This game has already finished.',
      });
      return;
    }

    const totalRounds =
      room.mode === 'memory_match' ? room.deck?.pairCount || 6 : room.questions.length;

    room.players.set(userId, {
      userId,
      fullName: fullName || 'Invited Friend',
      role: role || 'Radiographer',
      score: 0,
      correctCount: 0,
      roundIndex: 0,
      totalRounds,
      streak: 0,
      movesCount: 0,
      finished: false,
      elapsedMs: 0,
      connected: true,
      answeredItemIds: new Set(),
      matchedPairIds: new Set(),
      wrongAttemptsOnCurrent: 0,
      scrabbleRack: [],
    });

    broadcastRoomState(room);
    if (room.status === 'waiting' && countConnectedPlayers(room) >= 2) {
      startRoomCountdown(room);
    }
    return;
  }

  if (event === 'contest:start') {
    const code = String(data.roomCode || '').toUpperCase();
    const room = liveRooms.get(code);
    if (!room) return;
    if (room.hostId === data.userId && countConnectedPlayers(room) >= 2 && room.status === 'waiting') {
      startRoomCountdown(room);
    }
    return;
  }

  if (event === 'contest:leave') {
    const code = String(data.roomCode || '').toUpperCase();
    const userId = String(data.userId || '');
    const room = liveRooms.get(code);
    if (!room || !room.players.has(userId)) return;

    if (room.status === 'waiting') {
      room.players.delete(userId);
      if (room.players.size === 0) {
        clearRoomTimers(room);
        liveRooms.delete(code);
      } else {
        if (room.hostId === userId) {
          const remaining = Array.from(room.players.keys())[0];
          room.hostId = remaining;
        }
        broadcastRoomState(room);
      }
    } else if (room.status === 'countdown' || room.status === 'active') {
      const other = Array.from(room.players.values()).find((p) => p.userId !== userId);
      finishRoom(room, other?.userId || 'draw', userId);
    }
    return;
  }

  if (event === 'contest:submit_word') {
    const { roomCode, userId, itemId, guess } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode !== 'word_scramble') return;

    const player = room.players.get(userId);
    if (!player || player.finished) return;
    if (player.answeredItemIds.has(itemId)) return;

    const currentRoundIdx = room.sharedRoundIndex;
    const expectedItem = room.questions[currentRoundIdx];
    if (!expectedItem || expectedItem.id !== itemId) return;

    const graded = gradeContestWordAnswer(itemId, String(guess || ''));
    if (!graded.valid) return;

    const advanceSharedWordRound = () => {
      if (room.sharedGraceTimer) {
        clearTimeout(room.sharedGraceTimer);
        room.sharedGraceTimer = null;
      }
      room.sharedRoundDeadlineAt = null;
      room.sharedRoundIndex += 1;
      const done = room.sharedRoundIndex >= room.questions.length;
      const nowMs = Date.now();
      room.players.forEach((p) => {
        p.roundIndex = room.sharedRoundIndex;
        p.wrongAttemptsOnCurrent = 0;
        if (done) {
          p.finished = true;
          p.elapsedMs = room.startedAt ? nowMs - room.startedAt : 0;
        }
      });
      broadcastRoomState(room);
      if (done) {
        finishRoom(room);
      }
    };

    if (graded.correct) {
      player.answeredItemIds.add(itemId);
      player.streak += 1;
      const streakBonus = Math.min(player.streak - 1, 5) * 15;
      const existingSolver = room.questionSolvers.get(itemId);

      let earned = 0;
      let runnerUp = false;
      let firstSolverName: string | undefined;

      if (!existingSolver) {
        const speedBonus =
          Math.round((Math.max(0, room.remainingSec) / Math.max(1, room.durationSec)) * 30) + 25;
        earned = graded.points + streakBonus + speedBonus;
        room.questionSolvers.set(itemId, {
          firstSolverId: userId,
          firstSolverName: player.fullName,
          firstPoints: earned,
          solvedByIds: [userId],
          solvedPoints: { [userId]: earned },
        });
      } else {
        runnerUp = true;
        firstSolverName = existingSolver.firstSolverName;
        earned = Math.max(
          20,
          Math.min(existingSolver.firstPoints - 25, Math.round(graded.points * 0.65) + Math.min(streakBonus, 15))
        );
        existingSolver.solvedByIds.push(userId);
        existingSolver.solvedPoints = {
          ...(existingSolver.solvedPoints || {}),
          [userId]: earned,
        };
      }

      player.score += earned;
      player.correctCount += 1;
      player.wrongAttemptsOnCurrent = 0;

      const everyoneHandled = Array.from(room.players.values()).every((p) =>
        p.answeredItemIds.has(itemId)
      );

      if (everyoneHandled || room.players.size < 2) {
        advanceSharedWordRound();
        sendWs(socket, 'contest:answer_result', {
          roomCode: room.roomCode,
          itemId,
          correct: true,
          pointsEarned: earned,
          targetWord: graded.targetWord,
          explanation: graded.explanation,
          streak: player.streak,
          score: player.score,
          roundIndex: room.sharedRoundIndex,
          finished: player.finished,
          runnerUp,
          firstSolverName,
        });
      } else {
        if (!room.sharedRoundDeadlineAt) {
          room.sharedRoundDeadlineAt = Date.now() + 6000;
          const lockedRoundIdx = currentRoundIdx;
          room.sharedGraceTimer = setTimeout(() => {
            room.sharedGraceTimer = null;
            if (room.status === 'active' && room.sharedRoundIndex === lockedRoundIdx) {
              advanceSharedWordRound();
            }
          }, 6000);
        }
        sendWs(socket, 'contest:answer_result', {
          roomCode: room.roomCode,
          itemId,
          correct: true,
          pointsEarned: earned,
          targetWord: graded.targetWord,
          explanation: graded.explanation,
          streak: player.streak,
          score: player.score,
          roundIndex: room.sharedRoundIndex,
          finished: false,
          runnerUp,
          firstSolverName,
        });
        broadcastRoomState(room);
      }
    } else {
      player.streak = 0;
      player.wrongAttemptsOnCurrent += 1;
      sendWs(socket, 'contest:answer_result', {
        roomCode: room.roomCode,
        itemId,
        correct: false,
        pointsEarned: 0,
        streak: 0,
        score: player.score,
        roundIndex: room.sharedRoundIndex,
        finished: false,
      });
      broadcastRoomState(room);
    }
    return;
  }

  if (event === 'contest:submit_clinical') {
    const { roomCode, userId, itemId, selection } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode !== 'clinical_case') return;

    const player = room.players.get(userId);
    if (!player || player.finished) return;
    if (player.answeredItemIds.has(itemId)) return;

    const expectedItem = room.questions[player.roundIndex];
    if (!expectedItem || expectedItem.id !== itemId) return;

    const graded = gradeContestClinicalAnswer(itemId, {
      pathology: String(selection?.pathology || ''),
      modality: String(selection?.modality || ''),
      care: String(selection?.care || ''),
    });
    if (!graded.valid) return;

    player.answeredItemIds.add(itemId);
    let earned = 0;
    if (graded.correct) {
      player.streak += 1;
      const streakBonus = Math.min(player.streak - 1, 5) * 15;
      earned = graded.points + streakBonus;
      player.score += earned;
      player.correctCount += 1;
    } else {
      player.streak = 0;
      earned = graded.points;
      player.score += earned;
    }

    player.roundIndex += 1;
    if (player.roundIndex >= player.totalRounds) {
      player.finished = true;
      player.elapsedMs = room.startedAt ? Date.now() - room.startedAt : 0;
    }

    sendWs(socket, 'contest:answer_result', {
      roomCode: room.roomCode,
      itemId,
      correct: graded.correct,
      pointsEarned: earned,
      explanation: graded.explanation,
      streak: player.streak,
      score: player.score,
      roundIndex: player.roundIndex,
      finished: player.finished,
      pathologyCorrect: graded.pathologyCorrect,
      modalityCorrect: graded.modalityCorrect,
      careCorrect: graded.careCorrect,
      correctPathology: graded.correctPathology,
      correctModality: graded.correctModality,
      correctCare: graded.correctCare,
      stepsCorrect: graded.stepsCorrect,
    });

    broadcastRoomState(room);
    if (Array.from(room.players.values()).every((p) => p.finished)) {
      finishRoom(room);
    }
    return;
  }

  if (event === 'contest:submit_tf') {
    const { roomCode, userId, itemId, choice } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode !== 'true_false') return;

    const player = room.players.get(userId);
    if (!player || player.finished) return;
    if (player.answeredItemIds.has(itemId)) return;

    const expectedItem = room.questions[player.roundIndex];
    if (!expectedItem || expectedItem.id !== itemId) return;

    const graded = gradeContestTrueFalseAnswer(itemId, Boolean(choice));
    if (!graded.valid) return;

    player.answeredItemIds.add(itemId);
    let earned = 0;
    if (graded.correct) {
      player.streak += 1;
      const streakBonus = Math.min(player.streak - 1, 5) * 15;
      earned = graded.points + streakBonus;
      player.score += earned;
      player.correctCount += 1;
    } else {
      player.streak = 0;
    }

    player.roundIndex += 1;
    if (player.roundIndex >= player.totalRounds) {
      player.finished = true;
      player.elapsedMs = room.startedAt ? Date.now() - room.startedAt : 0;
    }

    sendWs(socket, 'contest:answer_result', {
      roomCode: room.roomCode,
      itemId,
      correct: graded.correct,
      pointsEarned: earned,
      expected: graded.expected,
      explanation: graded.explanation,
      streak: player.streak,
      score: player.score,
      roundIndex: player.roundIndex,
      finished: player.finished,
    });

    broadcastRoomState(room);
    if (Array.from(room.players.values()).every((p) => p.finished)) {
      finishRoom(room);
    }
    return;
  }

  if (event === 'contest:skip_round') {
    const { roomCode, userId, itemId } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode === 'memory_match') return;

    const player = room.players.get(userId);
    if (!player || player.finished) return;

    if (room.mode === 'word_scramble') {
      const currentIdx = room.sharedRoundIndex;
      const expectedItem = room.questions[currentIdx];
      if (!expectedItem || expectedItem.id !== itemId) return;
      player.answeredItemIds.add(itemId);
      player.streak = 0;
      player.wrongAttemptsOnCurrent = 0;

      const everyoneHandled = Array.from(room.players.values()).every((p) =>
        p.answeredItemIds.has(itemId)
      );

      if (everyoneHandled || room.players.size < 2) {
        if (room.sharedGraceTimer) {
          clearTimeout(room.sharedGraceTimer);
          room.sharedGraceTimer = null;
        }
        room.sharedRoundDeadlineAt = null;
        room.sharedRoundIndex += 1;
        const done = room.sharedRoundIndex >= room.questions.length;
        const nowMs = Date.now();
        room.players.forEach((p) => {
          p.roundIndex = room.sharedRoundIndex;
          if (done) {
            p.finished = true;
            p.elapsedMs = room.startedAt ? nowMs - room.startedAt : 0;
          }
        });
        sendWs(socket, 'contest:answer_result', {
          roomCode: room.roomCode,
          itemId,
          correct: false,
          pointsEarned: 0,
          streak: 0,
          score: player.score,
          roundIndex: room.sharedRoundIndex,
          finished: player.finished,
        });
        broadcastRoomState(room);
        if (done) finishRoom(room);
      } else {
        if (!room.sharedRoundDeadlineAt) {
          room.sharedRoundDeadlineAt = Date.now() + 6000;
          const lockedRoundIdx = currentIdx;
          room.sharedGraceTimer = setTimeout(() => {
            room.sharedGraceTimer = null;
            if (room.status === 'active' && room.sharedRoundIndex === lockedRoundIdx) {
              room.sharedRoundDeadlineAt = null;
              room.sharedRoundIndex += 1;
              const done = room.sharedRoundIndex >= room.questions.length;
              const nowMs = Date.now();
              room.players.forEach((p) => {
                p.roundIndex = room.sharedRoundIndex;
                if (done) {
                  p.finished = true;
                  p.elapsedMs = room.startedAt ? nowMs - room.startedAt : 0;
                }
              });
              broadcastRoomState(room);
              if (done) finishRoom(room);
            }
          }, 6000);
        }
        sendWs(socket, 'contest:answer_result', {
          roomCode: room.roomCode,
          itemId,
          correct: false,
          pointsEarned: 0,
          streak: 0,
          score: player.score,
          roundIndex: room.sharedRoundIndex,
          finished: false,
        });
        broadcastRoomState(room);
      }
      return;
    }

    const expectedItem = room.questions[player.roundIndex];
    if (!expectedItem || expectedItem.id !== itemId) return;

    player.answeredItemIds.add(itemId);
    player.streak = 0;
    player.roundIndex += 1;
    player.wrongAttemptsOnCurrent = 0;

    if (player.roundIndex >= player.totalRounds) {
      player.finished = true;
      player.elapsedMs = room.startedAt ? Date.now() - room.startedAt : 0;
    }

    sendWs(socket, 'contest:answer_result', {
      roomCode: room.roomCode,
      itemId,
      correct: false,
      pointsEarned: 0,
      streak: 0,
      score: player.score,
      roundIndex: player.roundIndex,
      finished: player.finished,
    });

    broadcastRoomState(room);
    if (Array.from(room.players.values()).every((p) => p.finished)) {
      finishRoom(room);
    }
    return;
  }

  if (event === 'contest:submit_memory_pair') {
    const { roomCode, userId, uidA, uidB } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode !== 'memory_match' || !room.deck) return;

    const player = room.players.get(userId);
    if (!player || player.finished) return;

    const result = validateContestMemoryPair(room.deck.id, String(uidA || ''), String(uidB || ''));
    if (!result.valid) return;

    player.movesCount = (player.movesCount || 0) + 1;
    let earned = 0;
    let alreadyClaimed = false;
    let claimedByName: string | undefined;

    if (result.matched && result.pairId) {
      const existingClaim = room.sharedMatchedPairs.get(result.pairId);
      if (existingClaim) {
        alreadyClaimed = true;
        claimedByName = existingClaim.playerName;
      } else {
        room.sharedMatchedPairs.set(result.pairId, {
          userId: player.userId,
          playerName: player.fullName,
        });
        player.matchedPairIds.add(result.pairId);
        player.correctCount = player.matchedPairIds.size;
        earned = Math.round(room.deck.points / room.deck.pairCount);
        player.score += earned;

        const totalMatched = room.sharedMatchedPairs.size;
        const boardComplete = totalMatched >= room.deck.pairCount;
        const nowMs = Date.now();
        room.players.forEach((p) => {
          p.roundIndex = totalMatched;
          if (boardComplete) {
            p.finished = true;
            p.elapsedMs = room.startedAt ? nowMs - room.startedAt : 0;
          }
        });
      }
    }

    const sharedMatchedObj = Object.fromEntries(room.sharedMatchedPairs.entries());

    sendWs(socket, 'contest:memory_result', {
      roomCode: room.roomCode,
      uidA: String(uidA || ''),
      uidB: String(uidB || ''),
      matched: result.matched && !alreadyClaimed,
      alreadyClaimed,
      claimedByName,
      pairId: result.pairId,
      matchedPairIds: Object.keys(sharedMatchedObj),
      sharedMatchedPairs: sharedMatchedObj,
      score: player.score,
      movesCount: player.movesCount,
      finished: player.finished,
    });

    broadcastRoomState(room);
    if (Array.from(room.players.values()).every((p) => p.finished)) {
      finishRoom(room);
    }
    return;
  }

  if (event === 'contest:scrabble_play') {
    const { roomCode, userId, placements } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode !== 'word_scramble') return;

    const player = room.players.get(userId);
    if (!player || player.finished) return;
    if (room.scrabbleTurnUserId !== userId) {
      sendWs(socket, 'contest:error', { message: 'Wait for your turn to play.' });
      return;
    }

    const rawPlacements: Array<{ row: number; col: number; tileId: string; assignedLetter?: string }> =
      Array.isArray(placements) ? placements : [];
    const rackById = new Map<string, ScrabbleTile>();
    player.scrabbleRack.forEach((t) => rackById.set(t.id, t));

    const resolvedPlacements: ScrabblePlacement[] = [];
    for (const rp of rawPlacements) {
      const owned = rackById.get(String(rp?.tileId || ''));
      if (!owned) {
        sendWs(socket, 'contest:error', { message: 'Tile verification failed. Please retry.' });
        return;
      }
      resolvedPlacements.push({
        row: Number(rp.row),
        col: Number(rp.col),
        tile: owned,
        assignedLetter: rp.assignedLetter ? String(rp.assignedLetter).toUpperCase().slice(0, 1) : undefined,
      });
    }

    const graded = validateAndScoreScrabbleMove(room.scrabbleBoard, resolvedPlacements, userId);
    if (!graded.valid || !graded.nextBoard) {
      sendWs(socket, 'contest:error', { message: graded.error || 'Invalid board word move.' });
      return;
    }

    const usedIds = new Set(resolvedPlacements.map((p) => p.tile.id));
    const keptRack = player.scrabbleRack.filter((t) => !usedIds.has(t.id));
    const { drawn, remainingBag } = drawScrabbleTiles(room.scrabbleBag, Math.max(0, 7 - keptRack.length));

    room.scrabbleBoard = graded.nextBoard;
    room.scrabbleBag = remainingBag;
    player.scrabbleRack = [...keptRack, ...drawn];
    player.score += graded.totalPoints;
    player.correctCount += graded.wordsFormed.length;
    player.movesCount = (player.movesCount || 0) + 1;
    player.streak += 1;
    room.scrabblePassStreak = 0;

    room.scrabbleMoves = [
      {
        id: `mv_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        userId: player.userId,
        playerName: player.fullName,
        type: 'play',
        points: graded.totalPoints,
        wordsFormed: graded.wordsFormed,
        createdAt: Date.now(),
      },
      ...room.scrabbleMoves,
    ].slice(0, 30);

    if (player.scrabbleRack.length === 0 && room.scrabbleBag.length === 0) {
      finalizeScrabbleRackAdjustments(room);
      finishRoom(room);
      return;
    }

    advanceScrabbleTurn(room);
    broadcastRoomState(room);
    return;
  }

  if (event === 'contest:scrabble_swap') {
    const { roomCode, userId, tileIds } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode !== 'word_scramble') return;

    const player = room.players.get(userId);
    if (!player || player.finished || room.scrabbleTurnUserId !== userId) return;

    const requestedIds = new Set<string>(Array.isArray(tileIds) ? tileIds.map(String) : []);
    const returnedTiles = player.scrabbleRack.filter((t) => requestedIds.has(t.id));
    if (returnedTiles.length === 0 || room.scrabbleBag.length === 0) return;

    const kept = player.scrabbleRack.filter((t) => !requestedIds.has(t.id));
    const { newTiles, nextBag } = swapScrabbleTilesInBag(
      room.scrabbleBag,
      returnedTiles,
      `${room.seed}_${room.scrabbleTurnNumber}`
    );

    player.scrabbleRack = [...kept, ...newTiles];
    room.scrabbleBag = nextBag;
    player.streak = 0;
    room.scrabblePassStreak += 1;

    room.scrabbleMoves = [
      {
        id: `mv_swap_${Date.now()}`,
        userId: player.userId,
        playerName: player.fullName,
        type: 'swap',
        points: 0,
        wordsFormed: [],
        swappedCount: returnedTiles.length,
        createdAt: Date.now(),
      },
      ...room.scrabbleMoves,
    ].slice(0, 30);

    if (room.scrabblePassStreak >= 4) {
      finalizeScrabbleRackAdjustments(room);
      finishRoom(room);
      return;
    }

    advanceScrabbleTurn(room);
    broadcastRoomState(room);
    return;
  }

  if (event === 'contest:scrabble_pass') {
    const { roomCode, userId } = data;
    const room = liveRooms.get(String(roomCode || '').toUpperCase());
    if (!room || room.status !== 'active' || room.mode !== 'word_scramble') return;

    const player = room.players.get(userId);
    if (!player || player.finished || room.scrabbleTurnUserId !== userId) return;

    player.streak = 0;
    room.scrabblePassStreak += 1;

    room.scrabbleMoves = [
      {
        id: `mv_pass_${Date.now()}`,
        userId: player.userId,
        playerName: player.fullName,
        type: 'pass',
        points: 0,
        wordsFormed: [],
        createdAt: Date.now(),
      },
      ...room.scrabbleMoves,
    ].slice(0, 30);

    if (room.scrabblePassStreak >= 4) {
      finalizeScrabbleRackAdjustments(room);
      finishRoom(room);
      return;
    }

    advanceScrabbleTurn(room);
    broadcastRoomState(room);
  }
}

function handleWsDisconnect(socket: WebSocket): void {
  const presence = presenceBySocket.get(socket);
  presenceBySocket.delete(socket);
  if (!presence) return;

  const set = socketsByUser.get(presence.userId);
  if (set) {
    set.delete(socket);
    if (set.size > 0) return; // User still has another active socket/tab
    socketsByUser.delete(presence.userId);
  }

  broadcastPresenceSnapshot();

  // Handle reconnect grace period in any active live room
  liveRooms.forEach((room) => {
    const player = room.players.get(presence.userId);
    if (!player) return;
    player.connected = false;
    broadcastRoomState(room);

    if (room.status === 'countdown' || room.status === 'active') {
      if (!room.disconnectTimers.has(presence.userId)) {
        const timer = setTimeout(() => {
          room.disconnectTimers.delete(presence.userId);
          if (!player.connected && room.status !== 'completed') {
            const other = Array.from(room.players.values()).find((p) => p.userId !== presence.userId);
            finishRoom(room, other?.userId || 'draw', presence.userId);
          }
        }, 20000);
        room.disconnectTimers.set(presence.userId, timer);
      }
    }
  });
}

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`StudiRad server running on http://0.0.0.0:${port}`);
  });

  const wss = new WebSocketServer({ noServer: true });

  const heartbeat = setInterval(() => {
    wss.clients.forEach((wsClient: any) => {
      if (wsClient.isAlive === false) {
        wsClient.terminate();
        return;
      }
      wsClient.isAlive = false;
      try {
        wsClient.ping();
      } catch {}
    });
  }, 30000);

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (socket: any) => {
    socket.isAlive = true;
    socket.on('pong', () => {
      socket.isAlive = true;
    });

    sendWs(socket, 'connected', { ok: true });
    sendWs(socket, 'presence:snapshot', getPresenceSnapshot());

    socket.on('message', (msg: any) => {
      handleWsMessage(socket, msg.toString());
    });

    socket.on('close', () => {
      handleWsDisconnect(socket);
    });
  });

  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = req.url || '';
    if (reqUrl.startsWith('/ws/contest')) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting server:', err);
});

