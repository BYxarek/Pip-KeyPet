
package com.keypet.pip

import android.content.ContentValues
import android.provider.MediaStore
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner

@Composable
internal fun PipCamera(modifier: Modifier, lens: Int, selectLens: (Int) -> Unit, controls: (CameraControls) -> Unit) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val executor = remember(context) { ContextCompat.getMainExecutor(context) }
    val previewView = remember(context) { PreviewView(context) }
    var capture by remember { mutableStateOf<ImageCapture?>(null) }
    var canFlip by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("Запускаем камеру…") }
    val takePhoto = photo@{
        val image = capture ?: return@photo
        if (busy || !owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) return@photo
        busy = true
        image.targetRotation = previewView.display?.rotation ?: 0
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, "Pip-" + System.currentTimeMillis())
            put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
            put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Pip")
        }
        val output = ImageCapture.OutputFileOptions.Builder(context.contentResolver,
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values).build()
        image.takePicture(output, executor, object : ImageCapture.OnImageSavedCallback {
            override fun onImageSaved(result: ImageCapture.OutputFileResults) {
                busy = false
                status = "Снимок в галерее"
            }
            override fun onError(error: ImageCaptureException) {
                busy = false
                status = "Не удалось сделать снимок"
            }
        })
    }
    val latest = rememberUpdatedState(takePhoto)
    DisposableEffect(Unit) {
        val callback = { latest.value.invoke() }
        PipService.shutter = callback
        onDispose { if (PipService.shutter === callback) PipService.shutter = null }
    }
    DisposableEffect(owner, lens) {
        val future = ProcessCameraProvider.getInstance(context)
        var provider: ProcessCameraProvider? = null
        var preview: Preview? = null
        var image: ImageCapture? = null
        var cancelled = false
        status = "Запускаем камеру…"
        future.addListener({
            if (!cancelled) {
                try {
                    val cameraProvider = future.get()
                    provider = cameraProvider
                    val requested = CameraSelector.Builder().requireLensFacing(lens).build()
                    val opposite = if (lens == CameraSelector.LENS_FACING_BACK) CameraSelector.DEFAULT_FRONT_CAMERA
                        else CameraSelector.DEFAULT_BACK_CAMERA
                    canFlip = cameraProvider.hasCamera(opposite)
                    if (!cameraProvider.hasCamera(requested)) {
                        status = "Выбранная камера недоступна"
                        return@addListener
                    }
                    val display = Preview.Builder().build()
                    val result = ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build()
                    preview = display
                    image = result
                    display.setSurfaceProvider(previewView.surfaceProvider)
                    cameraProvider.bindToLifecycle(owner, requested, display, result)
                    capture = result
                    status = "Спуск с Пипа или с экрана телефона"
                } catch (_: Exception) {
                    status = "Камера недоступна на этом устройстве"
                }
            }
        }, executor)
        onDispose {
            cancelled = true
            val previewUseCase = preview
            val captureUseCase = image
            if (previewUseCase != null && captureUseCase != null) provider?.unbind(previewUseCase, captureUseCase)
            capture = null
        }
    }
    val flip = {
        if (!busy && canFlip) selectLens(if (lens == CameraSelector.LENS_FACING_BACK) CameraSelector.LENS_FACING_FRONT
            else CameraSelector.LENS_FACING_BACK)
    }
    val cameraControls = CameraControls(status, canFlip && !busy, capture != null && !busy, flip, takePhoto)
    SideEffect { controls(cameraControls) }
    AndroidView(factory = { previewView }, modifier = modifier)
}

internal class CameraControls(
    val status: String,
    val canFlip: Boolean,
    val canCapture: Boolean,
    val flip: () -> Unit,
    val capture: () -> Unit,
)
