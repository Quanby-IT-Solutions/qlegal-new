allprojects {
    repositories {
        google()
        mavenCentral()
        // HyperVerge's KYC SDK (INT-03 / WIR-10). Its Android artefact is **not** on Maven
        // Central, though `hyperkyc_flutter`'s own build.gradle declares only Central and
        // Google — so a build resolving `co.hyperverge:hyperkyc` fails until this is added.
        // The repository is public and needs no credentials; the URL is HyperVerge's own,
        // from the plugin's README (`WN-127`).
        maven { url = uri("https://s3.ap-south-1.amazonaws.com/hvsdk/android/releases") }
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
subprojects {
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
