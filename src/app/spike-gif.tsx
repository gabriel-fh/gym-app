import { File, Paths } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { encodeGif, type GifFrame } from '@/features/exercises/gif-encode';
import { readVideoFrames } from '@/features/exercises/video-frames';

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export default function SpikeGif() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  const [line, setLine] = useState('starting');

  useEffect(() => {
    const run = async () => {
      const source = new File(Paths.cache, name ?? 't-portrait.mp4');
      const frames: GifFrame[] = [];
      const started = Date.now();
      console.log('SPIKE source', source.uri, source.exists, source.size);

      const read = await readVideoFrames(source.uri, {
        frame: (pixels, timeMs) => frames.push({ timeMs, pixels }),
        progress: (at, end) => setLine(`reading ${Math.round((at / end) * 100)}%`),
        breathe: wait,
      });
      const readMs = Date.now() - started;
      console.log('SPIKE read', JSON.stringify(read.plan), frames.length, 'frames', readMs, 'ms');
      console.log(
        'SPIKE times',
        frames
          .slice(0, 12)
          .map((frame) => Math.round(frame.timeMs))
          .join(','),
      );

      const encodeStarted = Date.now();
      const gif = await encodeGif(frames, read.plan, {
        progress: (done, total) => setLine(`encoding ${done}/${total}`),
        breathe: wait,
      });
      const encodeMs = Date.now() - encodeStarted;

      new File(Paths.cache, 'spike.gif').write(gif);
      new File(Paths.cache, 'spike.jpg').write(read.poster);
      const summary = `SPIKE done gif ${gif.length} B, poster ${read.poster.length} B, read ${readMs} ms, encode ${encodeMs} ms`;
      console.log(summary);
      setLine(summary);
    };

    run().catch((error: unknown) => {
      console.log('SPIKE failed', String(error));
      setLine(`failed ${String(error)}`);
    });
  }, [name]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text style={{ color: '#888' }}>{line}</Text>
    </View>
  );
}
