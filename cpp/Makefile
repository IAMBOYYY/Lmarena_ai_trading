CXX := g++
CXXFLAGS := -std=c++20 -O2 -Wall -Wextra

apex_strategies: main.cpp strategies.cpp strategies.hpp trading_engine.hpp
	$(CXX) $(CXXFLAGS) main.cpp strategies.cpp -o apex_strategies

clean:
	rm -f apex_strategies *.o
