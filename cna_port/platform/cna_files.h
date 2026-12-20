// Whole-file reads for the CNA host (host_cna.cpp): through CNA's platform file service
// (CNA/Platform/IPlatformSystemServices.hpp, TryLoadFile) when the CNA game runs, which also reads
// Android APK assets; otherwise (headless runs) from the file system.
#ifndef BLUPI_CNA_FILES_H
#define BLUPI_CNA_FILES_H

#include <cstdint>
#include <string>
#include <vector>

namespace blupi::cna
{
bool LoadFile(const std::string& path, std::vector<uint8_t>& out);
}

#endif
