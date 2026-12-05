pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "plix_tv"

include(":android-tv")
project(":android-tv").projectDir = file("apps/android-tv")

include(":plix-pinned-http")
project(":plix-pinned-http").projectDir = file("apps/mobile/modules/plix-pinned-http/android")
