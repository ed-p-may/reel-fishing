# Take the copyright and license texts from the same Godot build used for export.
extends SceneTree

func _initialize() -> void:
	var path := OS.get_cmdline_user_args()[0]
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		push_error("Cannot create Godot notices at " + path)
		quit(1)
		return
	file.store_line("Godot Engine " + Engine.get_version_info().string)
	file.store_line("https://godotengine.org/license/")
	file.store_line(Engine.get_license_text())
	for component in Engine.get_copyright_info():
		file.store_line("\n" + component.name)
		for part in component.parts:
			for owner in part.copyright:
				file.store_line("Copyright " + owner)
			file.store_line("License " + part.license)
	var licenses := Engine.get_license_info()
	for key in licenses:
		file.store_line("\n" + key + "\n" + licenses[key])
	file.flush()
	var error := file.get_error()
	file.close()
	quit(error)
