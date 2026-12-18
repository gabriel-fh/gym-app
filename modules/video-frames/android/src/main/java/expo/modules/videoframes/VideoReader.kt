package expo.modules.videoframes

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

internal class UnreadableVideoException(reason: String, cause: Throwable? = null) :
  CodedException("ERR_VIDEO_UNREADABLE", "The video could not be read: $reason", cause)

/** The frame's time, as a double, goes before its pixels. */
private const val HEADER_BYTES = 8
private const val POSTER_QUALITY = 82
private const val CODEC_WAIT_US = 10_000L

/** Turns of the decoder loop with nothing in and nothing out before it counts as stuck. */
private const val MAX_IDLE_TURNS = 250

/** Samples taken across each side of the block of video behind one pixel of the frame. */
private const val TAPS = 4

private fun frameBytes(timeMs: Double, width: Int, height: Int): ByteArray {
  val out = ByteArray(HEADER_BYTES + width * height * 2)
  ByteBuffer.wrap(out).order(ByteOrder.LITTLE_ENDIAN).putDouble(0, timeMs)
  return out
}

private fun putPixel(out: ByteArray, index: Int, red: Int, green: Int, blue: Int) {
  val r = red.coerceIn(0, 255)
  val g = green.coerceIn(0, 255)
  val b = blue.coerceIn(0, 255)
  val packed = ((r and 0xf8) shl 8) or ((g and 0xfc) shl 3) or (b shr 3)
  val at = HEADER_BYTES + index * 2
  out[at] = packed.toByte()
  out[at + 1] = (packed shr 8).toByte()
}

private interface FrameSource {
  fun next(minTimeMs: Double, outWidth: Int, outHeight: Int): ByteArray?
  fun close()
}

/**
 * A video being read from its start to its end. The frames come from the decoder run in
 * order, which is as fast as the phone decodes; a video the decoder will not hand out as
 * plain YUV falls back to asking for one frame at a time, slower and always there.
 */
internal class VideoReader(private val context: Context, private val uri: Uri) {
  /** The size as the video is watched, the rotation its file asks for applied. */
  val width: Int
  val height: Int
  val durationMs: Double

  private val rotation: Int
  private var source: FrameSource
  private var closed = false

  init {
    val facts = factsOf(context, uri)
    val turned = facts.rotation % 180 != 0

    rotation = facts.rotation
    durationMs = facts.durationMs
    width = if (turned) facts.encodedHeight else facts.encodedWidth
    height = if (turned) facts.encodedWidth else facts.encodedHeight

    source = try {
      CodecFrames(context, uri, rotation)
    } catch (error: Exception) {
      RetrieverFrames(context, uri, durationMs)
    }
  }

  @Synchronized
  fun next(minTimeMs: Double, outWidth: Int, outHeight: Int): ByteArray? {
    if (closed) {
      throw UnreadableVideoException("the video was closed")
    }

    val current = source

    try {
      return current.next(minTimeMs, outWidth, outHeight)
    } catch (error: Exception) {
      if (current !is CodecFrames) {
        throw UnreadableVideoException("no frame", error)
      }

      // The other reader finds a frame by its time, so it picks up where this one fell.
      current.close()

      try {
        val fallback = RetrieverFrames(context, uri, durationMs)
        source = fallback
        return fallback.next(minTimeMs, outWidth, outHeight)
      } catch (second: Exception) {
        throw UnreadableVideoException("no frame", second)
      }
    }
  }

  @Synchronized
  fun close() {
    if (!closed) {
      closed = true
      source.close()
    }
  }
}

private fun MediaMetadataRetriever.number(key: Int): Int = extractMetadata(key)?.toIntOrNull() ?: 0

private class VideoFacts(
  val encodedWidth: Int,
  val encodedHeight: Int,
  val rotation: Int,
  val durationMs: Double
)

private fun factsOf(context: Context, uri: Uri): VideoFacts {
  val retriever = MediaMetadataRetriever()

  val facts = try {
    retriever.setDataSource(context, uri)
    VideoFacts(
      encodedWidth = retriever.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH),
      encodedHeight = retriever.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT),
      rotation = ((retriever.number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) % 360) + 360) % 360,
      durationMs = retriever.number(MediaMetadataRetriever.METADATA_KEY_DURATION).toDouble()
    )
  } catch (error: Exception) {
    throw UnreadableVideoException("no metadata", error)
  } finally {
    retriever.release()
  }

  if (facts.encodedWidth <= 0 || facts.encodedHeight <= 0 || facts.durationMs <= 0) {
    throw UnreadableVideoException("no video track")
  }

  return facts
}

/** How the decoder's YUV becomes RGB, in 1/1024ths. */
private class ColorMath(standard: Int, fullRange: Boolean) {
  val lumaFloor = if (fullRange) 0 else 16
  val lumaGain = if (fullRange) 1024 else 1192
  val redFromV: Int
  val greenFromU: Int
  val greenFromV: Int
  val blueFromU: Int

  init {
    val bt601 = standard == MediaFormat.COLOR_STANDARD_BT601_PAL ||
      standard == MediaFormat.COLOR_STANDARD_BT601_NTSC

    if (bt601) {
      redFromV = if (fullRange) 1436 else 1634
      greenFromU = if (fullRange) 352 else 401
      greenFromV = if (fullRange) 731 else 833
      blueFromU = if (fullRange) 1815 else 2066
    } else {
      redFromV = if (fullRange) 1613 else 1836
      greenFromU = if (fullRange) 192 else 218
      greenFromV = if (fullRange) 479 else 546
      blueFromU = if (fullRange) 1900 else 2163
    }
  }
}

/** The decoder run from the first frame to the last, each frame read as it comes out. */
private fun colorOf(format: MediaFormat): ColorMath {
  val standard = if (format.containsKey(MediaFormat.KEY_COLOR_STANDARD)) {
    format.getInteger(MediaFormat.KEY_COLOR_STANDARD)
  } else {
    val tall = format.containsKey(MediaFormat.KEY_HEIGHT) &&
      format.getInteger(MediaFormat.KEY_HEIGHT) >= 720

    if (tall) MediaFormat.COLOR_STANDARD_BT709 else MediaFormat.COLOR_STANDARD_BT601_NTSC
  }
  val fullRange = format.containsKey(MediaFormat.KEY_COLOR_RANGE) &&
    format.getInteger(MediaFormat.KEY_COLOR_RANGE) == MediaFormat.COLOR_RANGE_FULL

  return ColorMath(standard, fullRange)
}

/** Points the extractor at the video track and starts a decoder that hands out YUV. */
private fun startDecoder(context: Context, uri: Uri, extractor: MediaExtractor): Pair<MediaCodec, ColorMath> {
  extractor.setDataSource(context, uri, null)
  val track = (0 until extractor.trackCount).firstOrNull {
    extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
  } ?: throw IllegalStateException("no video track")

  extractor.selectTrack(track)
  val format = extractor.getTrackFormat(track)
  val color = colorOf(format)
  format.setInteger(
    MediaFormat.KEY_COLOR_FORMAT,
    MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible
  )

  // A clip shot in HDR would come out washed without this.
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
    format.setInteger(MediaFormat.KEY_COLOR_TRANSFER_REQUEST, MediaFormat.COLOR_TRANSFER_SDR_VIDEO)
  }

  val mime = format.getString(MediaFormat.KEY_MIME) ?: throw IllegalStateException("no mime")
  val codec = MediaCodec.createDecoderByType(mime)

  try {
    codec.configure(format, null, null, 0)
    codec.start()
  } catch (error: Exception) {
    runCatching { codec.release() }
    throw error
  }

  return codec to color
}

/** The decoder run from the first frame to the last, each frame read as it comes out. */
private class CodecFrames(context: Context, uri: Uri, private val rotation: Int) : FrameSource {
  private val extractor = MediaExtractor()
  private val codec: MediaCodec
  private val info = MediaCodec.BufferInfo()
  private var inputDone = false
  private var outputDone = false
  private var color: ColorMath
  private val planes = Array(3) { ByteArray(0) }

  init {
    val started = try {
      startDecoder(context, uri, extractor)
    } catch (error: Exception) {
      runCatching { extractor.release() }
      throw error
    }

    codec = started.first
    color = started.second
  }

  override fun next(minTimeMs: Double, outWidth: Int, outHeight: Int): ByteArray? {
    val minTimeUs = (minTimeMs * 1000).toLong()
    var idle = 0

    while (!outputDone) {
      var moved = false

      if (!inputDone) {
        val index = codec.dequeueInputBuffer(CODEC_WAIT_US)

        if (index >= 0) {
          val buffer = codec.getInputBuffer(index) ?: throw IllegalStateException("no input buffer")
          val size = extractor.readSampleData(buffer, 0)

          if (size < 0) {
            codec.queueInputBuffer(index, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
            extractor.advance()
          }

          moved = true
        }
      }

      val index = codec.dequeueOutputBuffer(info, CODEC_WAIT_US)

      if (index >= 0) {
        moved = true

        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
          outputDone = true
        }

        var frame: ByteArray? = null

        try {
          if (info.size > 0 && info.presentationTimeUs >= minTimeUs) {
            val image = codec.getOutputImage(index)
              ?: throw IllegalStateException("the decoder gives no image")

            image.use {
              frame = pack(it, info.presentationTimeUs / 1000.0, outWidth, outHeight)
            }
          }
        } finally {
          codec.releaseOutputBuffer(index, false)
        }

        if (frame != null) {
          return frame
        }
      } else if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        moved = true
        color = colorOf(codec.outputFormat)
      }

      idle = if (moved) 0 else idle + 1

      if (idle > MAX_IDLE_TURNS) {
        throw IllegalStateException("the decoder stalled")
      }
    }

    return null
  }

  private fun plane(image: Image, which: Int): ByteArray {
    val buffer = image.planes[which].buffer
    val size = buffer.remaining()

    if (planes[which].size < size) {
      planes[which] = ByteArray(size)
    }

    buffer.get(planes[which], 0, size)
    return planes[which]
  }

  /**
   * Shrinks the frame to the size asked for, stands it upright and packs it as RGB565.
   * Each pixel is the mean of a grid of samples over the block of video behind it:
   * taking one sample would make still walls shimmer from frame to frame.
   */
  private fun pack(image: Image, timeMs: Double, outWidth: Int, outHeight: Int): ByteArray {
    val out = frameBytes(timeMs, outWidth, outHeight)
    val crop = image.cropRect
    val turned = rotation % 180 != 0
    val smallWidth = if (turned) outHeight else outWidth
    val smallHeight = if (turned) outWidth else outHeight

    // Ten-bit video comes two bytes a sample, the bits that matter in the second.
    val high = if (image.format == ImageFormat.YCBCR_P010) 1 else 0
    val luma = plane(image, 0)
    val chromaU = plane(image, 1)
    val chromaV = plane(image, 2)
    val lumaRow = image.planes[0].rowStride
    val lumaStep = image.planes[0].pixelStride
    val chromaRow = image.planes[1].rowStride
    val chromaStep = image.planes[1].pixelStride
    val math = color

    for (sy in 0 until smallHeight) {
      val y0 = crop.top + sy * crop.height() / smallHeight
      val y1 = max(y0 + 1, crop.top + (sy + 1) * crop.height() / smallHeight)
      val stepY = max(1, (y1 - y0) / TAPS)

      for (sx in 0 until smallWidth) {
        val x0 = crop.left + sx * crop.width() / smallWidth
        val x1 = max(x0 + 1, crop.left + (sx + 1) * crop.width() / smallWidth)
        val stepX = max(1, (x1 - x0) / TAPS)
        var sum = 0
        var count = 0
        var y = y0

        while (y < y1) {
          val row = y * lumaRow + high
          var x = x0

          while (x < x1) {
            sum += luma[row + x * lumaStep].toInt() and 0xff
            count += 1
            x += stepX
          }

          y += stepY
        }

        // The colour planes are half the size each way; four samples cover the block.
        var sumU = 0
        var sumV = 0

        for (corner in 0 until 4) {
          val cx = (if (corner % 2 == 0) x0 + (x1 - x0) / 4 else x0 + (x1 - x0) * 3 / 4) / 2
          val cy = (if (corner < 2) y0 + (y1 - y0) / 4 else y0 + (y1 - y0) * 3 / 4) / 2
          val at = cy * chromaRow + cx * chromaStep + high
          sumU += chromaU[at].toInt() and 0xff
          sumV += chromaV[at].toInt() and 0xff
        }

        val light = (sum / count - math.lumaFloor) * math.lumaGain
        val u = sumU / 4 - 128
        val v = sumV / 4 - 128
        val red = (light + math.redFromV * v + 512) shr 10
        val green = (light - math.greenFromU * u - math.greenFromV * v + 512) shr 10
        val blue = (light + math.blueFromU * u + 512) shr 10

        val index = when (rotation) {
          90 -> sx * outWidth + (smallHeight - 1 - sy)
          180 -> (smallHeight - 1 - sy) * outWidth + (smallWidth - 1 - sx)
          270 -> (smallWidth - 1 - sx) * outWidth + sy
          else -> sy * outWidth + sx
        }

        putPixel(out, index, red, green, blue)
      }
    }

    return out
  }

  override fun close() {
    runCatching { codec.stop() }
    runCatching { codec.release() }
    runCatching { extractor.release() }
  }
}

/** One frame asked for at a time, by its time. Slow, and reads whatever the phone plays. */
private class RetrieverFrames(
  context: Context,
  uri: Uri,
  private val durationMs: Double
) : FrameSource {
  private val retriever = MediaMetadataRetriever().apply { setDataSource(context, uri) }

  override fun next(minTimeMs: Double, outWidth: Int, outHeight: Int): ByteArray? {
    if (minTimeMs >= durationMs) {
      return null
    }

    val timeUs = (minTimeMs * 1000).toLong()
    val raw = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      retriever.getScaledFrameAtTime(
        timeUs,
        MediaMetadataRetriever.OPTION_CLOSEST,
        outWidth,
        outHeight
      )
    } else {
      retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST)
    } ?: return null

    val sized = if (raw.width != outWidth || raw.height != outHeight) {
      Bitmap.createScaledBitmap(raw, outWidth, outHeight, true)
    } else {
      raw
    }

    val pixels = IntArray(outWidth * outHeight)
    sized.getPixels(pixels, 0, outWidth, 0, 0, outWidth, outHeight)

    if (sized !== raw) {
      sized.recycle()
    }
    raw.recycle()

    val out = frameBytes(minTimeMs, outWidth, outHeight)

    for (index in pixels.indices) {
      val pixel = pixels[index]
      putPixel(out, index, (pixel shr 16) and 0xff, (pixel shr 8) and 0xff, pixel and 0xff)
    }

    return out
  }

  override fun close() {
    runCatching { retriever.release() }
  }
}

internal fun posterOf(context: Context, uri: Uri, maxSide: Int): ByteArray {
  val retriever = MediaMetadataRetriever()

  try {
    retriever.setDataSource(context, uri)
    val frame = retriever.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
      ?: throw UnreadableVideoException("no opening frame")
    val scale = min(1f, maxSide.toFloat() / max(frame.width, frame.height))
    val sized = if (scale < 1f) {
      Bitmap.createScaledBitmap(
        frame,
        max(1, (frame.width * scale).roundToInt()),
        max(1, (frame.height * scale).roundToInt()),
        true
      )
    } else {
      frame
    }
    val stream = ByteArrayOutputStream()
    sized.compress(Bitmap.CompressFormat.JPEG, POSTER_QUALITY, stream)

    if (sized !== frame) {
      sized.recycle()
    }
    frame.recycle()

    return stream.toByteArray()
  } catch (error: UnreadableVideoException) {
    throw error
  } catch (error: Exception) {
    throw UnreadableVideoException("no opening frame", error)
  } finally {
    retriever.release()
  }
}
