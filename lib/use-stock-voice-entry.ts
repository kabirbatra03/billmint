import { requireOptionalNativeModule } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform } from 'react-native';

const recognizer = Platform.OS === 'web' ? null :
  requireOptionalNativeModule<typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule>('ExpoSpeechRecognition');

type Session = { phase: 'permission' | 'recognizing' | 'cancelled' };
type VoiceState = 'idle' | 'starting' | 'listening' | 'finishing';

const noSpeech = 'No speech was recognized. Try again or type your description.';

export function useStockVoiceEntry(onTranscript: (transcript: string) => void) {
  const [state, setState] = useState<VoiceState>('idle');
  const [error, setError] = useState<string>();
  const active = useRef<Session | null>(null);
  const deliverTranscript = useEffectEvent(onTranscript);

  const cancel = useCallback(() => {
    const session = active.current;
    if (session?.phase === 'permission') {
      active.current = null;
      setState('idle');
    } else if (session?.phase === 'recognizing') {
      session.phase = 'cancelled';
      setState('finishing');
      recognizer?.abort();
    }
  }, []);
  useFocusEffect(useCallback(() => cancel, [cancel]));

  useEffect(() => {
    if (!recognizer) return;
    const start = recognizer.addListener('start', () => {
      if (active.current?.phase === 'recognizing') setState('listening');
    });
    const result = recognizer.addListener('result', ({ isFinal, results }) => {
      if (active.current?.phase !== 'recognizing' || !isFinal) return;
      const transcript = results[0]?.transcript.trim();
      if (transcript) deliverTranscript(transcript);
      else setError(noSpeech);
    });
    const noMatch = recognizer.addListener('nomatch', () => {
      if (active.current?.phase === 'recognizing') setError(noSpeech);
    });
    const failure = recognizer.addListener('error', ({ error }) => {
      if (active.current?.phase !== 'recognizing' || error === 'aborted') return;
      if (error === 'not-allowed') {
        setError('Allow microphone access in settings, or type your description.');
      } else if (error === 'no-speech' || error === 'speech-timeout') {
        setError(noSpeech);
      } else if (error === 'language-not-supported' && Platform.OS === 'android') {
        setError('Install offline English speech recognition in Android settings, or type your description.');
      } else {
        setError('Voice recognition is unavailable. Try again or type your description.');
      }
    });
    const end = recognizer.addListener('end', () => {
      if (active.current?.phase !== 'permission') {
        active.current = null;
        setState('idle');
      }
    });
    return () => {
      start.remove();
      result.remove();
      noMatch.remove();
      failure.remove();
      end.remove();
    };
  }, []);

  const toggle = async () => {
    if (active.current) {
      if (state === 'listening') {
        setState('finishing');
        recognizer?.stop();
      }
      return;
    }
    setError(undefined);
    if (!recognizer || !recognizer.supportsOnDeviceRecognition()) {
      setError('On-device voice recognition is unavailable. Type your description instead.');
      return;
    }
    const session: Session = { phase: 'permission' };
    active.current = session;
    setState('starting');
    try {
      const permission = await recognizer.requestMicrophonePermissionsAsync();
      if (active.current !== session) return;
      if (permission.granted) {
        session.phase = 'recognizing';
        recognizer.start({ lang: 'en-US', requiresOnDeviceRecognition: true });
        return;
      }
      setError('Allow microphone access to speak, or type your description.');
    } catch {
      if (active.current !== session) return;
      setError('Could not start voice recognition. Try again or type your description.');
    }
    active.current = null;
    setState('idle');
  };

  return { state, error, toggle, cancel };
}
