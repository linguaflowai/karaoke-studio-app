package expo.modules.karaokeexport

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import ai.onnxruntime.TensorInfo
import android.content.Context
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.nio.FloatBuffer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sin

/** Abtastrate, mit der MDX-Net-Modelle arbeiten. */
internal const val AI_MODEL_RATE = 44100

/** Einstellungen des Modells (liegt als vocal_model.json neben vocal_model.onnx in den Assets). */
internal class AiConfig(
  val nFft: Int,
  val hop: Int,
  val dimF: Int,
  val dimT: Int,
  val compensate: Float,
  val primary: String // "vocals", "instrumental" oder "auto"
)

internal fun readAiConfig(context: Context): AiConfig? {
  return try {
    val text = context.assets.open("vocal_model.json").bufferedReader().use { it.readText() }
    val o = JSONObject(text)
    AiConfig(
      o.getInt("n_fft"),
      o.optInt("hop", 1024),
      o.getInt("dim_f"),
      o.optInt("dim_t", 256),
      o.optDouble("compensate", 1.0).toFloat(),
      o.optString("primary", "auto")
    )
  } catch (e: Exception) {
    null
  }
}

/** Prueft nur die Assets, beruehrt keine ONNX-Klassen. */
internal fun aiModelAvailable(context: Context): Boolean {
  if (readAiConfig(context) == null) return false
  return try {
    context.assets.open("vocal_model.onnx").close()
    true
  } catch (e: Exception) {
    false
  }
}

private fun lanczos(x: Double, a: Int): Double {
  if (x == 0.0) return 1.0
  if (abs(x) >= a) return 0.0
  val px = PI * x
  return a * sin(px) * sin(px / a) / (px * px)
}

private fun shortAt(bytes: ByteArray, index: Int): Float =
  ((bytes[index].toInt() and 0xFF) or (bytes[index + 1].toInt() shl 8)).toShort().toFloat()

/**
 * Wandelt eine Stereo-PCM-Datei (16 Bit, L/R abwechselnd) blockweise auf eine andere Abtastrate um.
 * Es wird immer nur ein kleiner Block im Speicher gehalten. Rueckgabe: Anzahl Ausgabe-Frames.
 */
internal fun resampleStereoPcm(
  src: File,
  srcFrames: Long,
  srcRate: Int,
  dstRate: Int,
  dst: File
): Long {
  val ratio = srcRate.toDouble() / dstRate
  val dstFrames = (srcFrames / ratio).toLong()
  val taps = 3
  val block = 65536
  RandomAccessFile(src, "r").use { input ->
    BufferedOutputStream(FileOutputStream(dst), 1 shl 16).use { out ->
      var outPos = 0L
      while (outPos < dstFrames) {
        val count = minOf(block.toLong(), dstFrames - outPos).toInt()
        val readStart = maxOf(0L, (outPos * ratio).toLong() - taps - 1)
        val readEnd = minOf(srcFrames, ((outPos + count) * ratio).toLong() + taps + 2)
        val need = (readEnd - readStart).toInt()
        val bytes = ByteArray(need * 4)
        input.seek(readStart * 4)
        input.readFully(bytes)
        val chunk = ByteArray(count * 4)
        for (i in 0 until count) {
          val srcPos = (outPos + i) * ratio
          val base = floor(srcPos).toLong()
          var sumL = 0.0
          var sumR = 0.0
          var weightSum = 0.0
          for (tap in (1 - taps)..taps) {
            val idx = base + tap
            if (idx < readStart || idx >= readEnd) continue
            val w = lanczos(srcPos - idx, taps)
            val o = (idx - readStart).toInt() * 4
            sumL += shortAt(bytes, o) * w
            sumR += shortAt(bytes, o + 2) * w
            weightSum += w
          }
          if (weightSum != 0.0) {
            sumL /= weightSum
            sumR /= weightSum
          }
          val l = clampToShort(sumL.toFloat()).toInt()
          val r = clampToShort(sumR.toFloat()).toInt()
          chunk[i * 4] = (l and 0xFF).toByte()
          chunk[i * 4 + 1] = ((l shr 8) and 0xFF).toByte()
          chunk[i * 4 + 2] = (r and 0xFF).toByte()
          chunk[i * 4 + 3] = ((r shr 8) and 0xFF).toByte()
        }
        out.write(chunk)
        outPos += count
      }
    }
  }
  return dstFrames
}

/** FFT beliebiger Laenge (Bluestein), gebaut auf der Radix-2-FFT. Noetig fuer n_fft wie 6144 oder 7680. */
internal class BluesteinFft(private val n: Int) {
  private val m: Int
  private val fft: Fft
  private val chirpRe = FloatArray(n)
  private val chirpIm = FloatArray(n)
  private val bRe: FloatArray
  private val bIm: FloatArray
  private val aRe: FloatArray
  private val aIm: FloatArray

  init {
    var size = 1
    while (size < 2 * n - 1) size = size shl 1
    m = size
    fft = Fft(m)
    for (i in 0 until n) {
      val r = (i.toLong() * i) % (2L * n)
      val angle = PI * r / n
      chirpRe[i] = cos(angle).toFloat()
      chirpIm[i] = (-sin(angle)).toFloat()
    }
    bRe = FloatArray(m)
    bIm = FloatArray(m)
    bRe[0] = chirpRe[0]
    bIm[0] = -chirpIm[0]
    for (i in 1 until n) {
      bRe[i] = chirpRe[i]
      bIm[i] = -chirpIm[i]
      bRe[m - i] = chirpRe[i]
      bIm[m - i] = -chirpIm[i]
    }
    fft.transform(bRe, bIm)
    aRe = FloatArray(m)
    aIm = FloatArray(m)
  }

  /** Vorwaerts-FFT der Laenge n, an Ort und Stelle. */
  fun transform(re: FloatArray, im: FloatArray) {
    java.util.Arrays.fill(aRe, 0f)
    java.util.Arrays.fill(aIm, 0f)
    for (i in 0 until n) {
      aRe[i] = re[i] * chirpRe[i] - im[i] * chirpIm[i]
      aIm[i] = re[i] * chirpIm[i] + im[i] * chirpRe[i]
    }
    fft.transform(aRe, aIm)
    for (i in 0 until m) {
      val r = aRe[i] * bRe[i] - aIm[i] * bIm[i]
      val q = aRe[i] * bIm[i] + aIm[i] * bRe[i]
      aRe[i] = r
      aIm[i] = q
    }
    fft.inverse(aRe, aIm)
    for (i in 0 until n) {
      re[i] = aRe[i] * chirpRe[i] - aIm[i] * chirpIm[i]
      im[i] = aRe[i] * chirpIm[i] + aIm[i] * chirpRe[i]
    }
  }

  /** Rueckwaerts-FFT inklusive Skalierung 1/n. */
  fun inverse(re: FloatArray, im: FloatArray) {
    for (i in 0 until n) im[i] = -im[i]
    transform(re, im)
    val scale = 1f / n
    for (i in 0 until n) {
      re[i] *= scale
      im[i] = -im[i] * scale
    }
  }
}

/**
 * Gesangsentfernung mit einem MDX-Net-Modell (ONNX Runtime), komplett auf dem Geraet.
 *
 * Ablauf nach dem UVR-Schema: Audio in Abschnitten von dim_t Frames (bei hop 1024 etwa 6 Sekunden),
 * pro Abschnitt STFT -> Modell -> inverse STFT; je Abschnitt gehen nur die mittleren Samples in
 * das Ergebnis (Raender werden verworfen). Gelesen wird aus der Zwischendatei per RandomAccessFile,
 * es liegt immer nur ein Abschnitt im Speicher.
 */
internal class AiVocalSeparator(
  private val context: Context,
  private val config: AiConfig
) {

  private fun prepareModel(): File {
    val target = File(context.filesDir, "vocal_model.onnx")
    val stampFile = File(context.filesDir, "vocal_model.stamp")
    val stamp = try {
      context.packageManager.getPackageInfo(context.packageName, 0).lastUpdateTime.toString()
    } catch (e: Exception) {
      "0"
    }
    val current = if (stampFile.exists()) stampFile.readText() else ""
    if (!target.exists() || current != stamp) {
      context.assets.open("vocal_model.onnx").use { input ->
        FileOutputStream(target).use { out -> input.copyTo(out, 1 shl 20) }
      }
      stampFile.writeText(stamp)
    }
    return target
  }

  /** Instrumental (Stereo) -> instOut, Stimme (Mono) -> vocOut. Beide mit 44100 Hz. */
  fun run(
    pcmFile: File,
    totalFrames: Long,
    instOut: WavWriter,
    vocOut: WavWriter,
    onProgress: (Int) -> Unit
  ) {
    val nFft = config.nFft
    val hop = config.hop
    val trim = nFft / 2

    val modelFile = prepareModel()
    val env = OrtEnvironment.getEnvironment()
    val options = OrtSession.SessionOptions()
    options.setIntraOpNumThreads(Runtime.getRuntime().availableProcessors().coerceIn(2, 4))
    val session = env.createSession(modelFile.absolutePath, options)
    try {
      val inputName = session.inputNames.iterator().next()
      val tensorInfo = session.inputInfo[inputName]!!.info as TensorInfo
      val shape = tensorInfo.shape
      var dimF = config.dimF
      var dimT = config.dimT
      if (shape.size == 4) {
        if (shape[2] > 0) dimF = shape[2].toInt()
        if (shape[3] > 0) dimT = shape[3].toInt()
      }
      if (dimF > nFft / 2) {
        throw IllegalStateException("Modell passt nicht zur Konfiguration (dim_f $dimF, n_fft $nFft)")
      }

      val chunk = hop * (dimT - 1)
      val gen = chunk - 2 * trim
      if (gen <= 0) throw IllegalStateException("n_fft zu gross fuer den Abschnitt")
      val chunks = ((totalFrames + gen - 1) / gen).toInt()

      val window = FloatArray(nFft) { (0.5 - 0.5 * cos(2.0 * PI * it / nFft)).toFloat() }
      val bs = BluesteinFft(nFft)

      // Normierung der Ueberlappung (Summe der quadrierten Fenster je Position)
      val envelope = FloatArray(chunk)
      for (f in 0 until dimT) {
        val start = f * hop - trim
        for (j in 0 until nFft) {
          val p = start + j
          if (p in 0 until chunk) envelope[p] += window[j] * window[j]
        }
      }

      val xl = FloatArray(chunk)
      val xr = FloatArray(chunk)
      val olaL = FloatArray(chunk)
      val olaR = FloatArray(chunk)
      val inp = FloatArray(4 * dimF * dimT)
      val outArr = FloatArray(4 * dimF * dimT)
      val re = FloatArray(nFft)
      val im = FloatArray(nFft)
      val readBuf = ByteArray(chunk * 4)
      val instBytes = ByteArray(gen * 4)
      val vocBytes = ByteArray(gen * 2)
      val scaleIn = 1f / 32768f

      var primaryIsVocals: Boolean? = when (config.primary) {
        "vocals" -> true
        "instrumental" -> false
        else -> null
      }

      RandomAccessFile(pcmFile, "r").use { raf ->
        for (c in 0 until chunks) {
          val start = c.toLong() * gen - trim
          java.util.Arrays.fill(xl, 0f)
          java.util.Arrays.fill(xr, 0f)
          val from = maxOf(0L, start)
          val to = minOf(totalFrames, start + chunk)
          if (to > from) {
            val count = (to - from).toInt()
            raf.seek(from * 4)
            raf.readFully(readBuf, 0, count * 4)
            val offset = (from - start).toInt()
            for (i in 0 until count) {
              xl[offset + i] = shortAt(readBuf, i * 4) * scaleIn
              xr[offset + i] = shortAt(readBuf, i * 4 + 2) * scaleIn
            }
          }

          // STFT (center = true, reflect) und Modelleingabe [4][dimF][dimT]
          for (f in 0 until dimT) {
            val s0 = f * hop - trim
            for (j in 0 until nFft) {
              var p = s0 + j
              if (p < 0) p = -p else if (p >= chunk) p = 2 * (chunk - 1) - p
              p = p.coerceIn(0, chunk - 1)
              re[j] = xl[p] * window[j]
              im[j] = xr[p] * window[j]
            }
            bs.transform(re, im)
            for (k in 0 until dimF) {
              val nk = (nFft - k) % nFft
              val lr = (re[k] + re[nk]) * 0.5f
              val li = (im[k] - im[nk]) * 0.5f
              val rr = (im[k] + im[nk]) * 0.5f
              val ri = (re[nk] - re[k]) * 0.5f
              inp[(0 * dimF + k) * dimT + f] = lr
              inp[(1 * dimF + k) * dimT + f] = li
              inp[(2 * dimF + k) * dimT + f] = rr
              inp[(3 * dimF + k) * dimT + f] = ri
            }
          }

          // Modell
          val tensor = OnnxTensor.createTensor(
            env,
            FloatBuffer.wrap(inp),
            longArrayOf(1L, 4L, dimF.toLong(), dimT.toLong())
          )
          tensor.use { t ->
            session.run(mapOf(inputName to t)).use { result ->
              val outTensor = result.get(0) as OnnxTensor
              outTensor.floatBuffer.get(outArr)
            }
          }

          // Inverse STFT mit Ueberlappung
          java.util.Arrays.fill(olaL, 0f)
          java.util.Arrays.fill(olaR, 0f)
          for (f in 0 until dimT) {
            java.util.Arrays.fill(re, 0f)
            java.util.Arrays.fill(im, 0f)
            for (k in 0 until dimF) {
              val ar = outArr[(0 * dimF + k) * dimT + f]
              val ai = outArr[(1 * dimF + k) * dimT + f]
              val br = outArr[(2 * dimF + k) * dimT + f]
              val bi = outArr[(3 * dimF + k) * dimT + f]
              re[k] = ar - bi
              im[k] = ai + br
              if (k > 0) {
                re[nFft - k] = ar + bi
                im[nFft - k] = br - ai
              }
            }
            bs.inverse(re, im)
            val s0 = f * hop - trim
            for (j in 0 until nFft) {
              val p = s0 + j
              if (p in 0 until chunk) {
                olaL[p] += re[j] * window[j]
                olaR[p] += im[j] * window[j]
              }
            }
          }
          for (p in 0 until chunk) {
            val e = if (envelope[p] > 1e-6f) envelope[p] else 1f
            olaL[p] /= e
            olaR[p] /= e
          }

          val region = minOf(gen.toLong(), totalFrames - c.toLong() * gen).toInt()

          // Ausgabe pruefen
          var sumAbs = 0f
          var mixEnergy = 0f
          for (i in 0 until region) {
            sumAbs += abs(olaL[trim + i]) + abs(olaR[trim + i])
            mixEnergy += xl[trim + i] * xl[trim + i] + xr[trim + i] * xr[trim + i]
          }
          if (sumAbs.isNaN() || sumAbs.isInfinite()) {
            throw IllegalStateException("Modell lieferte ungueltige Werte")
          }
          val audible = mixEnergy / maxOf(1, region) > 1e-5f

          // Falls noetig: erkennen, ob das Modell Gesang oder Instrumental ausgibt
          if (primaryIsVocals == null && audible) {
            var sideP = 0.0
            var midP = 0.0
            var sideQ = 0.0
            var midQ = 0.0
            for (i in 0 until region) {
              val pl = olaL[trim + i]
              val pr = olaR[trim + i]
              val ql = xl[trim + i] - pl
              val qr = xr[trim + i] - pr
              sideP += ((pl - pr) * (pl - pr)).toDouble()
              midP += ((pl + pr) * (pl + pr)).toDouble()
              sideQ += ((ql - qr) * (ql - qr)).toDouble()
              midQ += ((ql + qr) * (ql + qr)).toDouble()
            }
            // Gesang liegt mittig: kleineres Seite/Mitte-Verhaeltnis
            primaryIsVocals = (sideP / (midP + 1e-9)) < (sideQ / (midQ + 1e-9))
          }
          val vocalsPrimary = primaryIsVocals ?: true

          var ib = 0
          var vb = 0
          for (i in 0 until region) {
            val mixL = xl[trim + i]
            val mixR = xr[trim + i]
            val pL = olaL[trim + i] * config.compensate
            val pR = olaR[trim + i] * config.compensate
            val vL: Float
            val vR: Float
            val iL: Float
            val iR: Float
            if (vocalsPrimary) {
              vL = pL
              vR = pR
              iL = mixL - pL
              iR = mixR - pR
            } else {
              iL = pL
              iR = pR
              vL = mixL - pL
              vR = mixR - pR
            }
            val il = clampToShort(iL * 32768f).toInt()
            val ir = clampToShort(iR * 32768f).toInt()
            val vm = clampToShort((vL + vR) * 0.5f * 32768f).toInt()
            instBytes[ib++] = (il and 0xFF).toByte()
            instBytes[ib++] = ((il shr 8) and 0xFF).toByte()
            instBytes[ib++] = (ir and 0xFF).toByte()
            instBytes[ib++] = ((ir shr 8) and 0xFF).toByte()
            vocBytes[vb++] = (vm and 0xFF).toByte()
            vocBytes[vb++] = ((vm shr 8) and 0xFF).toByte()
          }
          instOut.write(instBytes, ib)
          vocOut.write(vocBytes, vb)
          onProgress(((c + 1) * 100L / chunks).toInt())
        }
      }
    } finally {
      session.close()
    }
  }
}
