package expo.modules.videoframes

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Hands a video's frames to JavaScript, small and one at a time, so the app can make a
 * GIF of a movement out of a clip. Nothing else in the app can decode video.
 */
class VideoFramesModule : Module() {
  private val readers = ConcurrentHashMap<Int, VideoReader>()
  private val lastId = AtomicInteger(0)

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("VideoFrames")

    AsyncFunction("open") Coroutine { uri: String ->
      withContext(Dispatchers.IO) {
        val reader = VideoReader(context, Uri.parse(uri))
        val id = lastId.incrementAndGet()
        readers[id] = reader

        mapOf(
          "id" to id,
          "width" to reader.width,
          "height" to reader.height,
          "durationMs" to reader.durationMs
        )
      }
    }

    // The first frame at or after the time asked for, or null when the video is over:
    // eight bytes of its time in milliseconds (a little-endian double), then the picture
    // as RGB565, little-endian, at the size asked for.
    AsyncFunction("next") Coroutine { id: Int, minTimeMs: Double, width: Int, height: Int ->
      withContext(Dispatchers.IO) {
        val reader = readers[id] ?: throw UnreadableVideoException("the video was closed")
        reader.next(minTimeMs, width, height)
      }
    }

    // The opening frame as a JPEG, its longer side no larger than asked.
    AsyncFunction("poster") Coroutine { uri: String, maxSide: Int ->
      withContext(Dispatchers.IO) {
        posterOf(context, Uri.parse(uri), maxSide)
      }
    }

    AsyncFunction("close") Coroutine { id: Int ->
      withContext(Dispatchers.IO) {
        readers.remove(id)?.close()
      }
    }

    OnDestroy {
      readers.values.forEach { it.close() }
      readers.clear()
    }
  }
}
