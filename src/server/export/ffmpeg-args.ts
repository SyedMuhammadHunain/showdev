export function ffmpegArgs(fps: number, frameCount: number, outputPath: string): string[] {
  // Canvas JPEGs are full-range BT.601. Players assume limited-range BT.709 for HD, so the
  // pixels must be converted, not only tagged, or colours look washed out or shifted.
  const filters = [
    'scale=in_range=full:in_color_matrix=bt601:out_range=limited:out_color_matrix=bt709:flags=bicubic+accurate_rnd+full_chroma_int',
    'format=yuv420p',
    'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
  ].join(',');

  return [
    '-hide_banner',
    '-loglevel', 'error',
    '-y',
    '-f', 'image2pipe',
    '-c:v', 'mjpeg',
    '-framerate', String(fps),
    '-i', 'pipe:0',
    '-vf', filters,
    '-frames:v', String(frameCount),
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-color_range', 'tv',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-an',
    '-movflags', '+faststart',
    outputPath,
  ];
}
