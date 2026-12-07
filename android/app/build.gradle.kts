import org.gradle.api.file.DirectoryProperty
import org.gradle.api.tasks.Exec
import org.gradle.api.tasks.OutputDirectory

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.compose.compiler)
}

abstract class BuildAstryx : Exec() {
  @get:OutputDirectory
  abstract val outputDirectory: DirectoryProperty
}

val astryxFrontend = rootProject.layout.projectDirectory.dir("../frontend")
val npm = if (System.getProperty("os.name").startsWith("Windows")) "npm.cmd" else "npm"
val astryxOutput = layout.buildDirectory.dir("astryx")
val installAstryx by tasks.registering(Exec::class) {
  workingDir(astryxFrontend)
  commandLine(npm, "ci")
  inputs.files(astryxFrontend.file("package.json"), astryxFrontend.file("package-lock.json"))
  outputs.file(astryxFrontend.file("node_modules/.package-lock.json"))
}
val buildAstryx by tasks.registering(BuildAstryx::class) {
  dependsOn(installAstryx)
  workingDir(astryxFrontend)
  commandLine(npm, "run", "build:android")
  inputs.files(fileTree(astryxFrontend) {
    include("*.jsx", "*.js", "*.mjs", "*.css", "mobile.html", "package.json", "package-lock.json", "mood-faces/*.webp")
  }, rootProject.file("../docs/icons/pip-192.png"))
  outputDirectory.set(astryxOutput)
}

android {
  namespace = "com.keypet.pip"
  compileSdk = 36
  defaultConfig {
    applicationId = "com.keypet.pip"
    minSdk = 31
    targetSdk = 36
    versionCode = 7
    versionName = "1.1-rc.6"
  }

  buildTypes {
    release {
      isMinifyEnabled = false
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
  buildFeatures {
    compose = true
    aidl = false
    buildConfig = false
    shaders = false
  }

  packaging {
    resources {
      excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
  }
}

androidComponents.onVariants { variant ->
  variant.sources.assets?.addGeneratedSourceDirectory(buildAstryx, BuildAstryx::outputDirectory)
}

kotlin {
  jvmToolchain(17)
}

dependencies {
  val composeBom = platform(libs.androidx.compose.bom)
  implementation(composeBom)
  androidTestImplementation(composeBom)

  // Core Android dependencies
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.activity.compose)

  // Arch Components
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.viewmodel.compose)

  // Compose
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.compose.material3)
  // Tooling
  debugImplementation(libs.androidx.compose.ui.tooling)
  // Instrumented tests
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  debugImplementation(libs.androidx.compose.ui.test.manifest)

  // Local tests: jUnit, coroutines, Android runner
  testImplementation(libs.junit)

  // Instrumented tests: jUnit rules and runners
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.ext.junit)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.espresso.core)

  implementation("androidx.webkit:webkit:1.14.0")
  implementation("com.google.firebase:firebase-messaging:25.1.3")
  implementation("androidx.camera:camera-camera2:1.7.0")
  implementation("androidx.camera:camera-lifecycle:1.7.0")
  implementation("androidx.camera:camera-view:1.7.0")
}
