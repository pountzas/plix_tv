plugins {
    id("com.android.application")
    kotlin("android")
    kotlin("plugin.serialization")
    kotlin("plugin.compose")
}

val plixVersionCode = (findProperty("plixVersionCode") as String?)?.toIntOrNull() ?: 1
val plixRequireReleaseSigning = (findProperty("plixRequireReleaseSigning") as String?) == "true"

android {
    namespace = "tv.plix"
    compileSdk = 35

    defaultConfig {
        applicationId = "tv.plix"
        minSdk = 23
        targetSdk = 35
        versionCode = plixVersionCode
        versionName = "0.4.0" // x-release-please-version
    }

    signingConfigs {
        create("release") {
            val store = System.getenv("ANDROID_KEYSTORE_PATH")
            if (store != null) {
                storeFile = file(store)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: System.getenv("ANDROID_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            if (plixRequireReleaseSigning && System.getenv("ANDROID_KEYSTORE_PATH") == null) {
                throw GradleException(
                    "Release build requires ANDROID_KEYSTORE_PATH when plixRequireReleaseSigning is set",
                )
            }
            signingConfig = if (System.getenv("ANDROID_KEYSTORE_PATH") != null) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests.all {
            it.useJUnitPlatform()
        }
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

kotlin {
    jvmToolchain(21)
}

val watchProvidersSource =
    rootProject.layout.projectDirectory.file("packages/watch-providers/providers.v1.json")

tasks.register<Copy>("syncWatchProvidersV1") {
    from(watchProvidersSource)
    into(layout.projectDirectory.dir("src/main/assets/watch-providers"))
}

tasks.named("preBuild") {
    dependsOn("syncWatchProvidersV1")
}

tasks.register<Copy>("syncSvgFlagsFromSvgFlagsPackage") {
    val svgFlagsDir =
        providers.gradleProperty("svgFlagsPackageDir")
            .map { rootProject.layout.projectDirectory.dir(it) }
            .orElse(rootProject.layout.projectDirectory.dir("node_modules/svg-flags/flags"))
    from(svgFlagsDir) {
        include("gr.svg", "cy.svg", "de.svg", "it.svg", "gb.svg", "us.svg")
    }
    into(layout.projectDirectory.dir("src/main/assets/flags"))
}

dependencies {
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")

    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.foundation:foundation-layout")
    implementation("androidx.compose.runtime:runtime")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.tv:tv-material:1.0.0")

    val media3 = "1.9.4"
    implementation("androidx.media3:media3-exoplayer:$media3")
    implementation("androidx.media3:media3-exoplayer-hls:$media3")
    implementation("androidx.media3:media3-datasource:$media3")
    implementation("androidx.media3:media3-datasource-okhttp:$media3")
    implementation("androidx.media3:media3-ui-compose:$media3")
    implementation("androidx.media3:media3-common:$media3")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    val okhttp = "4.12.0"
    implementation("com.squareup.okhttp3:okhttp:$okhttp")

    implementation("androidx.exifinterface:exifinterface:1.3.7")

    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")

    val coil = "2.7.0"
    implementation("io.coil-kt:coil-compose:$coil")
    implementation("io.coil-kt:coil-svg:$coil")

    testImplementation(kotlin("test"))
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.9.0")
    testImplementation("com.squareup.okhttp3:mockwebserver:$okhttp")
    testImplementation("com.squareup.okhttp3:okhttp-tls:$okhttp")
}
