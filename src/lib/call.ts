import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import {
  joinCall,
  leaveCall,
  pollCall,
  sendSignal,
  setSharing,
  type CallPeer,
  type CallSignal,
} from '@/lib/chat.functions'

/**
 * Voice call + screen sharing for a room.
 *
 * Every participant connects straight to every other one (a WebRTC "mesh"), which is fine
 * for the 6-person limit. Netlify has no WebSockets, so the small signalling messages
 * (offer / answer / ICE candidate) travel through `sendSignal` and `pollCall`, the same
 * polling approach the chat uses. Audio and video never touch the server.
 *
 * Offers and answers follow the "perfect negotiation" pattern, so adding or removing a
 * screen share in the middle of a call renegotiates without breaking the connection.
 */

export type CallIdentity = {
  clientId: string
  secret: string
  name: string
  color: string
  device: { token: string; fp: string }
}

export type RemoteStreams = { audio: MediaStream | null; screen: MediaStream | null }
export type CallPhase = 'idle' | 'joining' | 'active'
export type AudioDevice = { id: string; label: string }

const MIC_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
}

/** Opens a microphone; a specific device is asked for with `exact`, then falls back to the default. */
async function openMic(deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-mic')
  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { ...MIC_CONSTRAINTS, deviceId: { exact: deviceId } },
      })
    } catch {
      /* the device is gone or busy: fall through to the default one */
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: MIC_CONSTRAINTS })
}

/** Output device selection (setSinkId) is not available in Safari / iOS. */
export function canPickOutput() {
  return typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype
}

const POLL_MS = 700
/** A peer that is missing from the member list this long is hung up. */
const PEER_GRACE_MS = 3_000
const MAX_POLL_FAILURES = 8

type EnvBag = { env?: Record<string, string | undefined> }

/**
 * Free Google STUN servers are always used. Some networks (mobile data, strict firewalls)
 * also need a TURN relay: set VITE_TURN_URL (comma separated), VITE_TURN_USERNAME and
 * VITE_TURN_CREDENTIAL in Netlify to add one.
 */
function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ]
  const env = (import.meta as unknown as EnvBag).env ?? {}
  if (env.VITE_TURN_URL) {
    servers.push({
      urls: env.VITE_TURN_URL.split(',').map((u) => u.trim()),
      username: env.VITE_TURN_USERNAME,
      credential: env.VITE_TURN_CREDENTIAL,
    })
  }
  return servers
}

/** Server messages are Turkish and meant for people; network errors are not. */
function friendlyError(error: unknown, fallback: string) {
  if (error instanceof Error && /[ğüşıöçĞÜŞİÖÇ]/.test(error.message)) return error.message
  return fallback
}

type Peer = {
  id: string
  pc: RTCPeerConnection
  /** The polite side gives way when both sides send an offer at the same moment. */
  polite: boolean
  makingOffer: boolean
  ignoreOffer: boolean
  /** Always present, so the microphone can be swapped later without renegotiating. */
  audioSender: RTCRtpSender | null
  screenSender: RTCRtpSender | null
  pendingCandidates: RTCIceCandidateInit[]
  lastListed: number
  /**
   * A peer created because the other side sent an offer waits for that offer before it
   * makes one itself, so the two sides never offer at the same moment.
   */
  holdOffers: boolean
  offerWasHeld: boolean
  /** The other person's call session; a new one (they left and rejoined) replaces the peer. */
  remoteSession: string | null
}

export function useCall(code: string, who: CallIdentity) {
  const [phase, setPhase] = useState<CallPhase>('idle')
  const [members, setMembers] = useState<CallPeer[]>([])
  const [remotes, setRemotes] = useState<Record<string, RemoteStreams>>({})
  const [muted, setMuted] = useState(false)
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)
  const [inputs, setInputs] = useState<AudioDevice[]>([])
  const [outputs, setOutputs] = useState<AudioDevice[]>([])
  const [inputId, setInputId] = useState('')
  const [outputId, setOutputId] = useState('')
  const [hasMic, setHasMic] = useState(false)

  const whoRef = useRef(who)
  const codeRef = useRef(code)
  const peersRef = useRef(new Map<string, Peer>())
  const localAudioRef = useRef<MediaStream | null>(null)
  const screenRef = useRef<MediaStream | null>(null)
  const cursorRef = useRef(0)
  const sendChain = useRef<Promise<unknown>>(Promise.resolve())
  const phaseRef = useRef<CallPhase>('idle')
  const sessionRef = useRef('')
  const mutedRef = useRef(false)
  const inputIdRef = useRef('')

  useEffect(() => {
    whoRef.current = who
    codeRef.current = code
  })

  const updatePhase = useCallback((next: CallPhase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  /** Signals are sent one after another so an offer always arrives before its candidates. */
  const signal = useCallback((to: string, kind: CallSignal['kind'], payload: unknown) => {
    sendChain.current = sendChain.current
      .then(() =>
        sendSignal({
          data: {
            code: codeRef.current,
            to,
            kind,
            payload: JSON.stringify({ s: sessionRef.current, d: payload }),
            ...whoRef.current,
          },
        }),
      )
      .catch(() => {})
  }, [])

  const closePeer = useCallback((id: string) => {
    const peer = peersRef.current.get(id)
    if (!peer) return
    peersRef.current.delete(id)
    peer.pc.onicecandidate = null
    peer.pc.ontrack = null
    peer.pc.onnegotiationneeded = null
    peer.pc.oniceconnectionstatechange = null
    peer.pc.close()
    setRemotes((prev) => {
      if (!(id in prev)) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  const createPeer = useCallback(
    (remoteId: string, holdOffers = false): Peer => {
      const pc = new RTCPeerConnection({ iceServers: iceServers() })
      const peer: Peer = {
        id: remoteId,
        pc,
        polite: whoRef.current.clientId > remoteId,
        makingOffer: false,
        ignoreOffer: false,
        audioSender: null,
        screenSender: null,
        pendingCandidates: [],
        lastListed: Date.now(),
        holdOffers,
        offerWasHeld: false,
        remoteSession: null,
      }
      peersRef.current.set(remoteId, peer)

      // One two-way audio transceiver per peer. Without a microphone it simply sends nothing
      // yet; when a microphone is picked later, replaceTrack() starts sending without any
      // renegotiation (this is also how switching input devices works).
      const mic = localAudioRef.current
      const micTrack = mic?.getAudioTracks()[0] ?? null
      const audioTransceiver = pc.addTransceiver('audio', {
        direction: 'sendrecv',
        streams: mic ? [mic] : [],
      })
      peer.audioSender = audioTransceiver.sender
      if (micTrack) void audioTransceiver.sender.replaceTrack(micTrack).catch(() => {})

      const screen = screenRef.current
      const screenTrack = screen?.getVideoTracks()[0]
      if (screen && screenTrack) peer.screenSender = pc.addTrack(screenTrack, screen)

      pc.onicecandidate = (event) => {
        if (event.candidate) signal(remoteId, 'candidate', event.candidate.toJSON())
      }
      const negotiate = async () => {
        try {
          peer.makingOffer = true
          await pc.setLocalDescription()
          if (pc.localDescription) signal(remoteId, 'offer', pc.localDescription.toJSON())
        } catch {
          /* the next negotiationneeded event retries */
        } finally {
          peer.makingOffer = false
        }
      }
      pc.onnegotiationneeded = () => {
        if (peer.holdOffers) {
          peer.offerWasHeld = true
          return
        }
        void negotiate()
      }
      if (holdOffers) {
        // If the awaited offer never shows up, stop waiting and offer ourselves.
        setTimeout(() => {
          if (!peer.holdOffers) return
          peer.holdOffers = false
          if (peer.offerWasHeld) void negotiate()
        }, 4_000)
      }
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed') pc.restartIce()
      }
      pc.ontrack = (event) => {
        const stream = event.streams[0] ?? new MediaStream([event.track])
        const isAudio = event.track.kind === 'audio'
        setRemotes((prev) => {
          const current = prev[remoteId] ?? { audio: null, screen: null }
          return {
            ...prev,
            [remoteId]: isAudio ? { ...current, audio: stream } : { ...current, screen: stream },
          }
        })
        if (!isAudio) {
          // The sharer stopped: the track leaves the stream when the call renegotiates.
          stream.onremovetrack = () => {
            if (stream.getVideoTracks().length > 0) return
            setRemotes((prev) => {
              const current = prev[remoteId]
              return current ? { ...prev, [remoteId]: { ...current, screen: null } } : prev
            })
          }
        }
      }
      return peer
    },
    [signal],
  )

  const handleSignal = useCallback(
    async (sig: CallSignal) => {
      let data: unknown
      let session: string
      try {
        const parsed = JSON.parse(sig.payload) as { s?: unknown; d?: unknown }
        if (typeof parsed.s !== 'string') return
        session = parsed.s
        data = parsed.d
      } catch {
        return
      }
      let peer = peersRef.current.get(sig.from)
      if (peer && peer.remoteSession !== null && peer.remoteSession !== session) {
        closePeer(sig.from) // they left and rejoined: start from a clean connection
        peer = undefined
      }
      peer ??= createPeer(sig.from, true)
      peer.remoteSession = session
      peer.lastListed = Date.now()
      const pc = peer.pc
      try {
        if (sig.kind === 'candidate') {
          const candidate = data as RTCIceCandidateInit
          // A candidate can overtake its offer: keep it until the remote description is set.
          if (!pc.remoteDescription) peer.pendingCandidates.push(candidate)
          else {
            try {
              await pc.addIceCandidate(candidate)
            } catch (error) {
              if (!peer.ignoreOffer) throw error
            }
          }
          return
        }
        const description = data as RTCSessionDescriptionInit
        peer.holdOffers = false // a description arrived: normal negotiation from here on
        const collision =
          description.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable')
        peer.ignoreOffer = !peer.polite && collision
        if (peer.ignoreOffer) return
        await pc.setRemoteDescription(description)
        for (const candidate of peer.pendingCandidates.splice(0)) {
          try {
            await pc.addIceCandidate(candidate)
          } catch {
            /* stale candidate */
          }
        }
        if (description.type === 'offer') {
          await pc.setLocalDescription()
          if (pc.localDescription) signal(sig.from, 'answer', pc.localDescription.toJSON())
        }
      } catch {
        /* a broken negotiation is replaced by the next one */
      }
    },
    [closePeer, createPeer, signal],
  )

  /** Connects to people who joined before me and hangs up on people who left. */
  const reconcile = useCallback(
    (list: CallPeer[]) => {
      const myId = whoRef.current.clientId
      const me = list.find((m) => m.clientId === myId)
      const now = Date.now()
      const listed = new Set<string>()
      for (const member of list) {
        if (member.clientId === myId) continue
        listed.add(member.clientId)
        const peer = peersRef.current.get(member.clientId)
        if (peer) peer.lastListed = now
        // The newer joiner starts the connection; older members wait for the offer.
        else if (me && member.joinedAt < me.joinedAt) createPeer(member.clientId)
      }
      for (const [id, peer] of peersRef.current) {
        if (!listed.has(id) && now - peer.lastListed > PEER_GRACE_MS) closePeer(id)
      }
    },
    [closePeer, createPeer],
  )

  const stopShareLocally = useCallback(() => {
    const stream = screenRef.current
    if (!stream) return false
    screenRef.current = null
    setScreenStream(null)
    for (const track of stream.getTracks()) {
      track.onended = null
      track.stop()
    }
    for (const peer of peersRef.current.values()) {
      if (!peer.screenSender) continue
      try {
        peer.pc.removeTrack(peer.screenSender)
      } catch {
        /* connection already closed */
      }
      peer.screenSender = null
    }
    return true
  }, [])

  const teardown = useCallback(
    (notifyServer: boolean) => {
      stopShareLocally()
      for (const id of [...peersRef.current.keys()]) closePeer(id)
      for (const track of localAudioRef.current?.getTracks() ?? []) track.stop()
      localAudioRef.current = null
      setMembers([])
      setRemotes({})
      mutedRef.current = false
      setMuted(false)
      setHasMic(false)
      setInputs([])
      setOutputs([])
      updatePhase('idle')
      if (notifyServer) void leaveCall({ data: { code: codeRef.current, ...whoRef.current } }).catch(() => {})
    },
    [closePeer, stopShareLocally, updatePhase],
  )

  /** Lists microphones and speakers (names only appear once the browser has mic permission). */
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const all = await navigator.mediaDevices.enumerateDevices()
      const pick = (kind: MediaDeviceKind, fallback: string): AudioDevice[] =>
        all
          .filter((d) => d.kind === kind && d.deviceId)
          .map((d, i) => ({ id: d.deviceId, label: d.label || `${fallback} ${i + 1}` }))
      setInputs(pick('audioinput', 'Mikrofon'))
      setOutputs(pick('audiooutput', 'Hoparlör'))
    } catch {
      /* the lists just stay as they were */
    }
  }, [])

  /** If the microphone is unplugged or taken away, tell the person instead of failing silently. */
  const watchMic = useCallback((stream: MediaStream | null) => {
    const track = stream?.getAudioTracks()[0]
    if (!track) return
    track.onended = () => {
      if (localAudioRef.current !== stream) return // already replaced on purpose
      toast.error('Mikrofon bağlantısı koptu. Ayarlardan başka bir mikrofon seçebilirsin.')
      setHasMic(false)
    }
  }, [])

  /** Switches to another microphone in the middle of the call. */
  const switchInput = useCallback(
    async (deviceId: string) => {
      if (phaseRef.current !== 'active') return
      let next: MediaStream
      try {
        next = await openMic(deviceId)
      } catch {
        toast.error('Bu mikrofon açılamadı. Başka bir tane dene.')
        return
      }
      const track = next.getAudioTracks()[0]
      if (!track) return
      track.enabled = !mutedRef.current // keep the mute state across the switch
      const previous = localAudioRef.current
      localAudioRef.current = next
      for (const peer of peersRef.current.values()) {
        try {
          await peer.audioSender?.replaceTrack(track)
        } catch {
          /* that connection is closing */
        }
      }
      for (const old of previous?.getTracks() ?? []) {
        old.onended = null
        old.stop()
      }
      watchMic(next)
      const activeId = track.getSettings().deviceId ?? deviceId
      inputIdRef.current = activeId
      setInputId(activeId)
      setHasMic(true)
      void refreshDevices()
    },
    [refreshDevices, watchMic],
  )

  /** Remembers the chosen speaker; the call panel applies it to the playing audio. */
  const switchOutput = useCallback((deviceId: string) => setOutputId(deviceId), [])

  const join = useCallback(async () => {
    if (phaseRef.current !== 'idle') return
    updatePhase('joining')
    let mic: MediaStream | null = null
    try {
      mic = await openMic()
    } catch {
      toast.info('Mikrofon açılamadı. Aramaya katılıyorsun ama sadece dinleyebilirsin.')
    }
    try {
      await joinCall({ data: { code: codeRef.current, ...whoRef.current } })
    } catch (error) {
      for (const track of mic?.getTracks() ?? []) track.stop()
      updatePhase('idle')
      toast.error(friendlyError(error, 'Aramaya katılınamadı. Tekrar dene.'))
      return
    }
    localAudioRef.current = mic
    sessionRef.current = crypto.randomUUID()
    cursorRef.current = 0
    mutedRef.current = false
    setMuted(false)
    setHasMic(mic !== null)
    watchMic(mic)
    const activeId = mic?.getAudioTracks()[0]?.getSettings().deviceId ?? ''
    inputIdRef.current = activeId
    setInputId(activeId)
    updatePhase('active')
    void refreshDevices()
  }, [updatePhase, refreshDevices, watchMic])

  const leave = useCallback(() => teardown(true), [teardown])

  const toggleMute = useCallback(() => {
    const tracks = localAudioRef.current?.getAudioTracks() ?? []
    if (tracks.length === 0 || tracks[0].readyState === 'ended') {
      toast.info('Mikrofonun yok, sadece dinleyebilirsin. Ayarlardan bir mikrofon seçebilirsin.')
      return
    }
    const nextMuted = !mutedRef.current
    mutedRef.current = nextMuted
    for (const track of tracks) track.enabled = !nextMuted
    setMuted(nextMuted)
  }, [])

  const toggleShare = useCallback(async () => {
    if (phaseRef.current !== 'active') return
    if (stopShareLocally()) {
      void setSharing({ data: { code: codeRef.current, sharing: false, ...whoRef.current } }).catch(() => {})
      return
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Bu cihaz ya da tarayıcı ekran paylaşımını desteklemiyor.')
      return
    }
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false })
    } catch {
      return // the person closed the picker
    }
    const track = stream.getVideoTracks()[0]
    if (!track) return
    if ('contentHint' in track) track.contentHint = 'detail'
    screenRef.current = stream
    setScreenStream(stream)
    // The browser's own "Stop sharing" button ends the track.
    track.onended = () => {
      if (stopShareLocally()) {
        void setSharing({ data: { code: codeRef.current, sharing: false, ...whoRef.current } }).catch(() => {})
      }
    }
    for (const peer of peersRef.current.values()) {
      peer.screenSender = peer.pc.addTrack(track, stream)
    }
    try {
      await setSharing({ data: { code: codeRef.current, sharing: true, ...whoRef.current } })
    } catch (error) {
      stopShareLocally()
      toast.error(friendlyError(error, 'Ekran paylaşımı başlatılamadı.'))
    }
  }, [stopShareLocally])

  // Plugging in or removing headphones / a microphone updates the lists.
  useEffect(() => {
    if (phase !== 'active' || !navigator.mediaDevices?.addEventListener) return
    const onChange = () => void refreshDevices()
    navigator.mediaDevices.addEventListener('devicechange', onChange)
    return () => navigator.mediaDevices.removeEventListener('devicechange', onChange)
  }, [phase, refreshDevices])

  // While in the call: heartbeat, member list and incoming signals.
  useEffect(() => {
    if (phase !== 'active') return
    let cancelled = false
    let failures = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    async function tick() {
      try {
        const res = await pollCall({
          data: { code: codeRef.current, after: cursorRef.current, ...whoRef.current },
        })
        if (cancelled) return
        failures = 0
        if (!res.inCall) {
          toast.info('Aramadan çıkarıldın.')
          teardown(false)
          return
        }
        setMembers(res.members)
        reconcile(res.members)
        for (const sig of res.signals) {
          cursorRef.current = Math.max(cursorRef.current, sig.id)
          await handleSignal(sig)
        }
      } catch (error) {
        failures += 1
        const banned = error instanceof Error && error.message.includes('banlandın')
        if (!cancelled && (banned || failures >= MAX_POLL_FAILURES)) {
          toast.error(banned ? 'Banlandığın için aramadan çıkarıldın.' : 'Arama bağlantısı koptu.')
          teardown(false)
          return
        }
      } finally {
        if (!cancelled) timer = setTimeout(tick, POLL_MS)
      }
    }
    void tick()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [phase, teardown, reconcile, handleSignal])

  // Leaving the room page hangs up.
  useEffect(() => {
    return () => {
      if (phaseRef.current !== 'idle') teardown(true)
    }
  }, [teardown])

  const canShare = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia

  return {
    phase,
    members,
    remotes,
    muted,
    screenStream,
    sharing: screenStream !== null,
    canShare,
    inputs,
    outputs,
    inputId,
    outputId,
    hasMic,
    canPickOutput: canPickOutput(),
    switchInput,
    switchOutput,
    join,
    leave,
    toggleMute,
    toggleShare,
  }
}

export type CallController = ReturnType<typeof useCall>
